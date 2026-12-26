import { useState, useEffect, useRef } from 'react';
import './App.css';

const cast = [
  { name: 'Businesswoman 02', short: 'Businesswoman', color: '#cf795a', url: '/models/characters/Business_Female_02.glb' },
  { name: 'Businessman 01', short: 'Businessman', color: '#7786bc', url: '/models/characters/Business_Male_01.glb' },
  { name: 'Omalucy', short: 'Omalucy', color: '#83a58a', url: '/models/characters/omalucy.glb' },
];


function CharacterPreview({ character, onReady, action = 'idle', actionId = 0 }) {
  const mount = useRef(null);
  const drag = useRef({x:0,y:0,active:false,moved:false});
  const [hint,setHint] = useState('Drag to turn me · tap me to interact');
  useEffect(() => {
    let disposed=false, renderer, scene, camera, model, frame=0, observer, rig=null;
    const element=mount.current;
    if(!element || !character) return;
    const start=async()=>{
      try{
        const [THREE,{GLTFLoader},{MeshoptDecoder}]=await Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('three/addons/libs/meshopt_decoder.module.js')]);
        if(disposed)return;
        scene=new THREE.Scene(); camera=new THREE.PerspectiveCamera(32,1,.01,100);
        renderer=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'low-power'});
        renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5)); renderer.setClearColor(0,0); renderer.outputColorSpace=THREE.SRGBColorSpace;
        element.appendChild(renderer.domElement);
        const resize=()=>{const w=Math.max(1,element.clientWidth),h=Math.max(1,element.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
        observer=new ResizeObserver(resize);observer.observe(element);resize();
        scene.add(new THREE.HemisphereLight(0xffffff,0x777777,2.1));
        const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(1,3,4);scene.add(light);
        const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
        loader.load(character.url,gltf=>{
          if(disposed)return;
          model=gltf.scene;model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;if(o.material){o.material.side=THREE.DoubleSide;o.material.needsUpdate=true;}}});
          model.updateMatrixWorld(true);
          const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),height=size.y||1,scale=1.72/height;
          model.scale.setScalar(scale);model.position.set(-((bounds.min.x+bounds.max.x)/2)*scale,-bounds.min.y*scale,-((bounds.min.z+bounds.max.z)/2)*scale);scene.add(model);
          // These GLBs contain no embedded animation clips. Build a small procedural
          // arm rig from their actual Bip01 / Mixamo-style bone names instead.
          const armBones=[];
          model.updateMatrixWorld(true);
          const modelWorldQ=model.getWorldQuaternion(new THREE.Quaternion());
          const inverseModelQ=modelWorldQ.clone().invert();
          model.traverse(o=>{
            if(!o.isBone)return;
            const raw=o.name.toLowerCase().replace(/[^a-z0-9]/g,'');
            const side=/(left|bip01l)/.test(raw)?'left':/(right|bip01r)/.test(raw)?'right':null;
            if(!side)return;
            let segment=null;
            if(/clavicle|shoulder/.test(raw))segment='shoulder';
            else if(/upperarm|leftarm|rightarm/.test(raw))segment='upper';
            else if(/forearm/.test(raw))segment='fore';
            else if(/hand$/.test(raw))segment='hand';
            if(!segment)return;
            const child=segment==='upper'?o.children.find(c=>c.isBone):null;
            let baseDirection=null,baseWorld=null;
            if(child){
              const from=o.getWorldPosition(new THREE.Vector3());
              const to=child.getWorldPosition(new THREE.Vector3());
              baseDirection=to.sub(from).applyQuaternion(inverseModelQ).normalize();
              baseWorld=o.getWorldQuaternion(new THREE.Quaternion());
            }
            armBones.push({bone:o,base:o.quaternion.clone(),side,segment,child,baseDirection,baseWorld});
          });
          element.dataset.armBones=String(armBones.length);
          rig={arms:armBones,baseRotation:model.rotation.y,turnY:0,turnX:0,action:'idle',until:0,start:performance.now()};
          element.dataset.modelLoaded='true';onReady?.(true);
        },undefined,error=>{console.error('Preview GLB load failed',error);element.dataset.modelLoaded='false';onReady?.(false);});
        camera.position.set(0,.92,3.7);camera.lookAt(0,.88,0);
        const draw=()=>{if(disposed)return;frame=requestAnimationFrame(draw);const now=performance.now(),t=now/1000;
          if(model&&rig){
            const active=now<rig.until,phase=(now-(rig.until-2200))/1000;
            model.position.y=Math.sin(t*1.4)*.012+(active?Math.abs(Math.sin(phase*5))*.09:0);
            model.rotation.y=rig.baseRotation+rig.turnY; model.rotation.x=rig.turnX;
            const wave=rig.action==='wave'&&active, dance=rig.action==='dance'&&active, jump=rig.action==='jump'&&active, react=rig.action==='react'&&active;
            model.rotation.z=(dance?Math.sin(t*9)*.10:0)+(react?Math.sin(t*18)*.045:0);
            model.updateMatrixWorld(true);
            const modelQ=model.getWorldQuaternion(new THREE.Quaternion());
            const inverseModel=modelQ.clone().invert();
            rig.arms.forEach(({bone,base,side,segment,child,baseDirection,baseWorld})=>{
              const sign=baseDirection ? Math.sign(baseDirection.x|| (side==='right'?-1:1)) : (side==='right'?-1:1);
              if(segment==='upper'&&child&&baseDirection&&baseWorld){
                let target=new THREE.Vector3(sign*.54,-.84,.10);
                if(wave&&side==='right')target.set(sign*.72,.68,.08);
                else if(dance)target.set(sign*.76,.52,Math.sin(t*7+(side==='right'?0:Math.PI))*.12);
                else if(jump)target.set(sign*.68,.72,.08);
                else if(react)target.set(sign*.76,.48,.12);
                // Keep the upper arms outboard: inward-crossing arm poses make
                // the hands clip through the chest on narrow character rigs.
                target.x=sign*Math.max(Math.abs(target.x),.52);
                target.normalize();
                const deltaModel=new THREE.Quaternion().setFromUnitVectors(baseDirection,target);
                const worldDelta=modelQ.clone().multiply(deltaModel).multiply(inverseModel);
                const desiredWorld=worldDelta.multiply(baseWorld);
                const parentWorld=bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
                bone.quaternion.copy(parentWorld.multiply(desiredWorld));
              } else {
                let z=0,x=0;
                if(wave&&side==='right'&&segment==='fore'){z=Math.sin(t*10)*.16;x=.08;}
                if(dance&&segment==='fore')x=Math.sin(t*7)*.14;
                if(jump&&segment==='fore')z=sign*-.12;
                if(react&&segment==='fore')x=.22;
                bone.quaternion.copy(base).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(x,0,z)));
              }
            });
            if(!active){rig.action='idle';model.rotation.z=Math.sin(t*1.1)*.012;}
          }
          renderer.render(scene,camera);
        };draw();
        const onAction=e=>{if(!rig)return;rig.action=e.detail.action;rig.until=performance.now()+(e.detail.action==='wave'?2600:1800);element.dataset.activeAction=e.detail.action;};
        const onTurn=e=>{if(!rig)return;rig.turnY+=e.detail.dx*.012;rig.turnX=Math.max(-.25,Math.min(.25,rig.turnX+e.detail.dy*.004));element.dataset.turnY=String(rig.turnY);};
        element.addEventListener('character-action',onAction);element.addEventListener('character-turn',onTurn);
        element._removeCharacterAction=()=>{element.removeEventListener('character-action',onAction);element.removeEventListener('character-turn',onTurn);};
      }catch(error){console.error('Preview renderer failed',error);onReady?.(false);}
    };
    element.dataset.modelLoaded='false';onReady?.(false);start();
    return()=>{disposed=true;cancelAnimationFrame(frame);observer?.disconnect();element._removeCharacterAction?.();if(model)model.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});renderer?.dispose();renderer?.domElement.remove();};
  },[character?.url]);
  useEffect(()=>{if(!mount.current||!action||action==='idle')return;mount.current.dispatchEvent(new CustomEvent('character-action',{detail:{action,actionId}}));},[action,actionId]);
  const pointerDown=e=>{drag.current={x:e.clientX,y:e.clientY,active:true,moved:false};e.currentTarget.setPointerCapture?.(e.pointerId);};
  const pointerMove=e=>{if(!drag.current.active)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;if(Math.abs(dx)+Math.abs(dy)>2)drag.current.moved=true;const canvas=mount.current?.querySelector('canvas');if(canvas){const ev=new CustomEvent('character-turn',{detail:{dx,dy}});mount.current.dispatchEvent(ev);}drag.current.x=e.clientX;drag.current.y=e.clientY;};
  const pointerUp=()=>{if(!drag.current.active)return;const tapped=!drag.current.moved;drag.current.active=false;if(tapped){mount.current?.dispatchEvent(new CustomEvent('character-action',{detail:{action:'react',actionId:Date.now()}}));setHint('Hey! I felt that. Try dragging me around.');}};
  return <div className="character-preview-canvas" ref={mount} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp} onPointerLeave={pointerUp} data-testid="character-preview-canvas" aria-label={hint} />;
}
export default function App() {
  const [selected, setSelected] = useState(0);
  const [previewAction, setPreviewAction] = useState('idle');
  const [previewActionId, setPreviewActionId] = useState(0);
  const animatePreview = action => { setPreviewAction(action); setPreviewActionId(id => id + 1); };
  const [cameraOpen, setCameraOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState(false);
  const [supported, setSupported] = useState(null);
  const video = useRef(null);
  const stream = useRef(null);
  const host = useRef(null);
  const api = useRef({});
  const audio = useRef(null);
  const anim = useRef(null);

  useEffect(() => {
    setSupported(Boolean(navigator.xr));
    setPhone(/Android|iPhone|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900));
    audio.current = new Audio('/audio/greeting.mp3');
    audio.current.preload = 'auto';
    return () => {
      audio.current?.pause();
      stream.current?.getTracks().forEach(track => track.stop());
      api.current.cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (video.current && stream.current) {
      video.current.srcObject = stream.current;
      video.current.play().catch(error => console.warn('Camera video play blocked', error));
    }
  }, [cameraOpen]);

  // The selected GLB preview is rendered by <model-viewer> directly in the camera page.


  const stopPreview = () => {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
  };

  const resumeCamera = async () => {
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      stream.current = media;
      if (video.current) {
        video.current.srcObject = media;
        await video.current.play().catch(() => {});
      }
    } catch (error) {
      console.error('Camera preview could not resume', error);
      setMessage('Camera preview could not resume. Reload and allow camera access.');
    }
  };

  const openCamera = async () => {
    if (!phone) {
      setMessage('Open Hello AR on your phone to use the camera.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage('Camera access is unavailable. Open this page in Chrome on your Android phone using HTTPS.');
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      stream.current = media;
      setCameraOpen(true);
      setMessage('');
    } catch (error) {
      console.error('Hello AR camera permission failed', error);
      setMessage(error.name === 'NotAllowedError' ? 'Allow camera access in your browser settings, then try again.' : 'Could not open the camera. Please try again.');
    }
  };

  const playGreeting = () => {
    if (!audio.current) return;
    audio.current.pause();
    audio.current.currentTime = 0;
    animatePreview('wave');
    anim.current?.wave();
    audio.current.play().catch(error => console.error('Hello AR greeting playback failed:', error));
  };

  const enterAR = async () => {
    if (!navigator.xr) {
      setMessage('Live camera preview works here, but markerless AR needs Chrome on a compatible Android phone.');
      return;
    }
    setMessage('Opening AR…');
    stopPreview();

    // requestSession must be called directly from the user's tap, before any
    // dynamic imports or other awaited work can consume transient activation.
    let sessionError = null;
    let sessionPromise;
    try {
      sessionPromise = navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: document.querySelector('.app') },
      }).catch(error => { sessionError = error; return null; });
    } catch (error) {
      console.error('Hello AR session request failed', error);
      setMessage('AR session could not start. Your browser allows camera access, but this phone may not support ARCore hit-testing.');
      await resumeCamera();
      return;
    }

    let THREE, GLTFLoader, MeshoptDecoder, session;
    try {
      [THREE, { GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
        import('three'),
        import('three/addons/loaders/GLTFLoader.js'),
        import('three/addons/libs/meshopt_decoder.module.js'),
      ]);
      session = await sessionPromise;
      if (!session) throw sessionError || new Error('AR session was not granted');
    } catch (error) {
      console.error('Hello AR could not prepare its AR session', error);
      setMessage(error?.name === 'NotSupportedError'
        ? 'This phone/browser does not support AR hit-testing (ARCore). Camera permission alone is not enough.'
        : `AR could not start: ${error?.name || 'Unknown error'}. Camera preview has been restored.`);
      await resumeCamera();
      return;
    }

    // Do not keep two WebGL contexts alive on mobile. Release the picker preview
    // renderer before creating the immersive renderer.
    setStarted(true);
    setCameraOpen(false);
    setMessage('Tap the floor in the camera view to place your character.');
    // Let React unmount the camera preview renderer before creating the AR WebGL context.
    await new Promise(resolve => requestAnimationFrame(resolve));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .01, 30);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight);
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    host.current.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(1, 4, 2);
    scene.add(light);

    // A centre aiming indicator follows the floor hit-test. The user aims by
    // moving the phone, then taps to place at the point shown by the indicator.
    const model = new THREE.Group();
    model.visible = false;
    scene.add(model);
    const reticle = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(.105, .135, 40),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, depthTest: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.renderOrder = 1000;
    reticle.add(ring);
    const reticleDot = new THREE.Mesh(
      new THREE.CircleGeometry(.018, 20),
      new THREE.MeshBasicMaterial({ color: 0x8cf0bd, side: THREE.DoubleSide, depthTest: false })
    );
    reticleDot.rotation.x = -Math.PI / 2;
    reticleDot.position.y = .002;
    reticleDot.renderOrder = 1001;
    reticle.add(reticleDot);
    reticle.visible = false;
    scene.add(reticle);
    let mixer, viewerSpace, ref, hitTestSource = null, loadToken = 0, pose = null;
    let placeRequested = false;
    let hasPlacement = false;
    const up = new THREE.Vector3(0, 1, 0);

    const loadCharacter = index => {
      const token = ++loadToken;
      pose = null;
      model.clear();
      model.visible = hasPlacement && index >= 0;
      mixer = null;
      if (index < 0) return;
      const arLoader = new GLTFLoader();
      arLoader.setMeshoptDecoder(MeshoptDecoder);
      arLoader.load(cast[index].url, gltf => {
        if (token !== loadToken) return;
        const root = gltf.scene;
        root.traverse(o => {
          if (o.isMesh) {
            o.frustumCulled = false;
            if (o.material) { o.material.side = THREE.DoubleSide; o.material.needsUpdate = true; }
          }
        });
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const height = size.y || Math.max(size.x, size.z);
        const scale = 1.68 / height;
        root.scale.setScalar(scale);
        // Move the model's actual lowest point to its local origin. The origin
        // is then placed directly on the detected floor plane.
        root.position.set(
          -((box.min.x + box.max.x) / 2) * scale,
          -box.min.y * scale,
          -((box.min.z + box.max.z) / 2) * scale
        );
        model.add(root);
        mixer = new THREE.AnimationMixer(root);
        const find = (...names) => names.map(n => root.getObjectByName(n)).find(Boolean);
        const female = index === 0;
        const bones = {
          spine: find('Bip01 Spine', 'Spine'),
          chest: find('Bip01 Spine2', 'Spine02', 'Spine01'),
          shoulder: find(female ? 'Bip01 R Clavicle' : 'RightShoulder'),
          upper: find(female ? 'Bip01 R UpperArm' : 'RightArm'),
          fore: find(female ? 'Bip01 R Forearm' : 'RightForeArm'),
          hand: find(female ? 'Bip01 R Hand' : 'RightHand'),
        };
        const originals = Object.fromEntries(Object.entries(bones).filter(([, bone]) => bone).map(([key, bone]) => [key, bone.quaternion.clone()]));
        pose = { bones, originals, waveUntil: 0 };
        anim.current = { wave: () => { if (pose) pose.waveUntil = performance.now() + 2600; } };
      }, undefined, error => {
        console.error('Hello AR character failed to load', error);
        setMessage('Could not load this character. Please try another.');
      });
    };

    loadCharacter(selected);
    renderer.domElement.style.pointerEvents = 'auto';

    renderer.xr.addEventListener('sessionstart', async () => {
      try {
        const activeSession = renderer.xr.getSession();
        viewerSpace = await activeSession.requestReferenceSpace('viewer');
        ref = await activeSession.requestReferenceSpace('local');
        hitTestSource = await activeSession.requestHitTestSource({ space: viewerSpace });
      } catch (error) {
        console.error('Continuous floor scanning could not start', error);
        setMessage('Surface scanning is unavailable in this browser. Try a supported Android phone with ARCore.');
      }
    });
    renderer.xr.addEventListener('sessionend', () => {
      viewerSpace = null;
      hitTestSource?.cancel?.();
      hitTestSource = null;
      reticle.visible = false;
      renderer.setAnimationLoop(null);
      overlayRoot?.removeEventListener('pointerdown', tap);
      renderer.dispose();
      renderer.domElement.remove();
      if (api.current.renderer === renderer) api.current = {};
      setStarted(false);
      setPlaced(false);
      setCameraOpen(true);
      setMessage('');
      if (navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
          .then(async media => {
            stream.current = media;
            if (video.current) {
              video.current.srcObject = media;
              await video.current.play().catch(() => {});
            }
          })
          .catch(error => {
            console.warn('Could not resume camera preview after AR', error);
            setMessage('Camera preview could not resume. Please reload and allow camera access.');
          });
      }
    });

    // Attach the session only after all lifecycle listeners are registered.
    try {
      await renderer.xr.setSession(session);
    } catch (error) {
      console.error('Hello AR could not attach the AR session', error);
      await session.end().catch(() => {});
      setStarted(false);
      setMessage('Could not enter AR mode. Camera preview has been restored.');
      renderer.dispose();
      renderer.domElement.remove();
      await resumeCamera();
      return;
    }

    const overlayRoot = document.querySelector('.app');
    const tap = event => {
      if (!renderer.xr.isPresenting || !hitTestSource) return;
      if (event.target?.closest?.('button, a, input, select, textarea')) return;
      placeRequested = true;
      setMessage('Locking the character onto the scanned floor point…');
    };
    overlayRoot?.addEventListener('pointerdown', tap);
    renderer.setAnimationLoop((_, frame) => {
      if (frame && hitTestSource && ref) {
        const results = frame.getHitTestResults(hitTestSource);
        let floorPose = null;
        for (const result of results) {
          const candidate = result.getPose(ref);
          if (!candidate) continue;
          const hitMatrix = new THREE.Matrix4().fromArray(candidate.transform.matrix);
          const normal = new THREE.Vector3(0, 1, 0).transformDirection(hitMatrix);
          // Ignore walls and steep surfaces: only accept a near-horizontal floor.
          if (normal.y >= 0.72) { floorPose = { candidate, hitMatrix, normal }; break; }
        }
        if (floorPose) {
          reticle.visible = true;
          reticle.position.setFromMatrixPosition(floorPose.hitMatrix);
          reticle.quaternion.setFromRotationMatrix(floorPose.hitMatrix);
          if (placeRequested) {
            placeRequested = false;
            model.position.copy(reticle.position);
            // Keep the character upright and facing the user, rather than
            // inheriting any tilt/roll from the detected surface transform.
            const viewerPose = frame.getViewerPose(viewerSpace);
            const viewMatrix = viewerPose?.transform?.matrix;
            if (viewMatrix) {
              const viewerForward = new THREE.Vector3(0, 0, -1).transformDirection(new THREE.Matrix4().fromArray(viewMatrix));
              viewerForward.y = 0;
              if (viewerForward.lengthSq() > 0.0001) {
                viewerForward.normalize();
                const yaw = Math.atan2(-viewerForward.x, -viewerForward.z);
                model.quaternion.setFromAxisAngle(up, yaw);
              } else model.quaternion.identity();
            } else model.quaternion.identity();
            hasPlacement = selected >= 0;
            model.visible = hasPlacement;
            setPlaced(true);
            setMessage(selected >= 0 ? 'Placed on the detected floor. Move the phone to scan and aim again.' : 'Choose a character to say hello.');
            if (selected >= 0) playGreeting();
          }
        } else {
          reticle.visible = false;
          if (placeRequested) {
            placeRequested = false;
            setMessage('No floor detected under the aiming indicator. Slowly move your phone across a clear floor area.');
          }
        }
      }
      mixer?.update(.016);
      if (pose) {
        const t = performance.now() / 1000;
        const waving = performance.now() < pose.waveUntil;
        const set = (key, euler) => {
          const bone = pose.bones[key], original = pose.originals[key];
          if (bone && original) bone.quaternion.copy(original).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...euler)));
        };
        set('spine', [0, 0, Math.sin(t * 1.1) * .018]);
        set('chest', [Math.sin(t * 1.6) * .012, 0, Math.sin(t * .8) * .012]);
        set('shoulder', waving ? [-.85, 0, -.25] : [Math.sin(t * 1.2) * .018, 0, 0]);
        set('upper', waving ? [-1.05, 0, -.28 + Math.sin(t * 9) * .12] : [Math.sin(t * 1.3) * .02, 0, 0]);
        set('fore', waving ? [0, 0, Math.sin(t * 9) * .25] : [0, 0, 0]);
        set('hand', waving ? [0, 0, Math.sin(t * 9) * .12] : [0, 0, 0]);
      }
      renderer.render(scene, camera);
    });

    api.current = {
      renderer, model, loadCharacter,
      cleanup: () => {
        loadToken++;
        renderer.setAnimationLoop(null);
        renderer.domElement.removeEventListener('pointerdown', tap);
        renderer.xr.getSession()?.end();
        renderer.dispose();
        renderer.domElement.remove();
      },
    };
  };

  const chooseCharacter = index => {
    setSelected(index);
    if (started && api.current.loadCharacter) api.current.loadCharacter(index);
  };

  return (
    <main className="app">
      <div className={started ? "scene ar-scene" : "scene"} ref={host} />
      {!phone ? (
        <section className="welcome">
          <header><span className="brandmark">h.</span><span>HELLO AR</span><span className="live">MADE FOR MOBILE</span></header>
          <div className="hero compact">
            <h1>Make room<br />for <em>hello.</em></h1>
            <p>Open on your phone to begin.</p>
            <img className="qr" alt="QR code to open Hello AR on your phone" src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(location.href)}`} />
            <small className="hint">Scan to open on your phone</small>
          </div>
          <footer>HELLO AR <span>01 / 03</span></footer>
        </section>
      ) : !cameraOpen && !started ? (
        <section className="welcome mobile-welcome">
          <header><span className="brandmark">h.</span><span>HELLO AR</span></header>
          <div className="hero compact">
            <h1>Make room<br />for <em>hello.</em></h1>
            <button className="start" onClick={openCamera}>Hello AR <span>↗</span></button>
            {message && <small className="notice">{message}</small>}
          </div>
          <footer>POINT · PLACE · SAY HELLO <span>01 / 03</span></footer>
        </section>
      ) : cameraOpen ? (
        <section className="camera-page">
          <header className="camera-header">
            <button className="back" onClick={() => { stopPreview(); setCameraOpen(false); setMessage(''); }}>‹</button>
            <span className="brandmark">h.</span><b>HELLO AR</b>
            <span className="live">CAMERA READY</span>
          </header>
          <div className={started ? "camera-frame ar-active" : "camera-frame"}>
            <video ref={video} autoPlay muted playsInline />
            <div className="character-live-preview" aria-label="Selected character preview">{selected >= 0 ? <CharacterPreview key={cast[selected].url} character={cast[selected]} action={previewAction} actionId={previewActionId} /> : <span>Choose a character to preview</span>}</div>
            <div className="camera-overlay"><span>{started ? (placed ? message : "Tap the floor to place your character") : "Choose a character · your preview appears here"}</span><span className="camera-dot" /></div>
          </div>
          <div className="picker-heading"><b>Who should join you?</b><small>Swipe to choose</small></div>
          <div className="character-picker" role="group" aria-label="Choose an AR character">
            <button className={selected === -1 ? 'character-card selected' : 'character-card'} onClick={() => chooseCharacter(-1)}>
              <span className="character-avatar none-avatar">−</span><b>None</b>
            </button>
            {cast.map((character, index) => (
              <button key={character.name} className={selected === index ? 'character-card selected' : 'character-card'} onClick={() => chooseCharacter(index)}>
                <span className="character-avatar" style={{ '--tone': character.color }}>✦</span><b>{character.name}</b>
              </button>
            ))}
          </div>
          <div className="camera-actions">
            {message && <small className="notice">{message}</small>}
            <div className="controls inline-controls">
              <button onClick={() => chooseCharacter(selected < 0 ? 0 : (selected + 1) % cast.length)}>Next</button>
              <button onClick={() => { animatePreview('reposition'); setPlaced(false); if (started) api.current.model?.clear(); }}>Reposition</button>
              <button onClick={() => { animatePreview('remove'); setPlaced(false); api.current.model?.clear(); audio.current?.pause(); }}>Remove</button>
              <button onClick={playGreeting}>Say hello</button>
              <button onClick={() => animatePreview('wave')}>Wave</button>
              <button onClick={() => animatePreview('dance')}>Dance</button>
              <button onClick={() => animatePreview('jump')}>Jump</button>
              {started && <button onClick={() => api.current.renderer?.xr.getSession()?.end()}>Exit AR</button>}
            </div>
            <small className="hint">Drag the character to turn them. Tap to make them react.</small>
          </div>
        </section>
      ) : (
        <>
          <div className="ar-top"><span>HELLO AR</span><button onClick={() => api.current.renderer?.xr.getSession()?.end()}>Exit</button></div>
          <div className="tip">{placed ? message : 'Tap a spot on the floor to place your character'}</div>
          <div className="controls">
            <button onClick={() => chooseCharacter(selected < 0 ? 0 : (selected + 1) % cast.length)}>Next</button>
            <button onClick={() => { setPlaced(false); if (api.current.model) api.current.model.visible = false; }}>Reposition</button>
            <button onClick={() => { setPlaced(false); if (api.current.model) { api.current.model.visible = false; api.current.model.clear(); } audio.current?.pause(); }}>Remove</button>
            <button onClick={playGreeting}>Say hello</button>
          </div>
        </>
      )}
    </main>
  );
}
