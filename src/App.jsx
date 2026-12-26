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
  const [started, setStarted] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState(false);
  const [supported, setSupported] = useState(null);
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
      api.current.cleanup?.();
    };
  }, []);

  const playGreeting = () => {
    if (!audio.current) return;
    audio.current.pause();
    audio.current.currentTime = 0;
    anim.current?.wave();
    audio.current.play().catch(error => console.error('Hello AR greeting playback failed:', error));
  };

  const enterAR = async () => {
    if (!navigator.xr) {
      setMessage('AR is not available in this browser. Open this page in Chrome on a compatible Android phone with ARCore enabled.');
      return;
    }
    setMessage('Opening AR…');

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
      setMessage('AR session could not start. This phone may not support ARCore floor detection.');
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
        ? 'This phone/browser does not support AR hit-testing (ARCore).'
        : `AR could not start: ${error?.name || 'Unknown error'}. Check ARCore support and camera permission, then try again.`);
      return;
    }

    setStarted(true);
    setMessage('Starting the AR camera and floor scanning…');
    await new Promise(resolve => requestAnimationFrame(resolve));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .01, 30);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setClearColor(0x000000, 0);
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
    // Keep the most recent valid floor hit briefly so a dropped tracking frame
    // cannot turn a valid tap into a no-op.
    let lastFloorMatrix = null, lastFloorAt = 0;
    let placeRequested = false;
    let placeRequestedAt = 0;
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

    let hitTestStarted = false;
    const startHitTesting = async () => {
      if (hitTestStarted || !session) return;
      hitTestStarted = true;
      try {
        // Use the exact session granted by the browser. Starting this after
        // setSession avoids relying on a renderer lifecycle event that some
        // mobile WebXR implementations dispatch before listeners are ready.
        viewerSpace = await session.requestReferenceSpace('viewer');
        ref = await session.requestReferenceSpace('local');
        hitTestSource = await Promise.race([
          session.requestHitTestSource({ space: viewerSpace }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Hit-test initialization timed out after 8 seconds')), 8000)),
        ]);
        setMessage('Floor scanning is on. Move your phone slowly until the circle appears.');
      } catch (error) {
        hitTestStarted = false;
        console.error('Continuous floor scanning could not start', error);
        setMessage(`Camera is open, but floor scanning failed (${error?.message || error?.name || 'unknown error'}). The camera should remain visible; check ARCore / Google Play Services for AR.`);
      }
    };
    renderer.xr.addEventListener('sessionstart', startHitTesting);
    renderer.xr.addEventListener('sessionend', () => {
      viewerSpace = null;
      hitTestSource?.cancel?.();
      hitTestSource = null;
      reticle.visible = false;
      renderer.setAnimationLoop(null);
      overlayRoot?.removeEventListener('pointerup', tap);
      renderer.domElement.removeEventListener('pointerup', tap);
      session.removeEventListener('select', requestPlacement);
      renderer.dispose();
      renderer.domElement.remove();
      if (api.current.renderer === renderer) api.current = {};
      setStarted(false);
      setPlaced(false);
      setMessage('');
    });

    // Attach the session only after all lifecycle listeners are registered.
    try {
      await renderer.xr.setSession(session);
      // Do not block the render loop on Android hit-test initialization.
      // Some WebXR implementations leave requestHitTestSource pending while
      // the immersive camera is already active; the scene must keep rendering.
      startHitTesting().catch(error => {
        console.error('Hello AR hit-test startup failed', error);
        setMessage(`Camera is open, but floor scanning did not start: ${error?.name || 'unknown error'}.`);
      });
    } catch (error) {
      console.error('Hello AR could not attach the AR session', error);
      await session.end().catch(() => {});
      setStarted(false);
      setMessage('Could not enter AR mode. Check that this phone supports ARCore, then try again.');
      renderer.dispose();
      renderer.domElement.remove();
      return;
    }

    const overlayRoot = document.querySelector('.app');
    const requestPlacement = () => {
      if (!renderer.xr.isPresenting) {
        setMessage('AR is not active yet. Wait for the camera and floor circle, then tap Place.');
        return;
      }
      placeRequested = true;
      placeRequestedAt = performance.now();
      setMessage(reticle.visible
        ? 'Tap received. Placing your character…'
        : 'Tap received. I am still looking for a floor surface — move the phone slowly.');
    };
    const tap = event => {
      if (event.target?.closest?.('button, a, input, select, textarea')) return;
      requestPlacement();
    };
    // WebXR select is the reliable input event for a screen tap in immersive AR.
    // Keep the DOM overlay pointer handler as a fallback for browsers that expose it.
    session.addEventListener('select', requestPlacement);
    // Some Android WebXR browsers deliver screen touches to the XR canvas
    // rather than the DOM overlay. Listen on both paths; duplicate events are
    // harmless because placement is a single queued request.
    renderer.domElement.addEventListener('pointerup', tap);
    overlayRoot?.addEventListener('pointerup', tap);
    renderer.setAnimationLoop((_, frame) => {
      if (frame && hitTestSource && ref) {
        const results = frame.getHitTestResults(hitTestSource);
        let floorPose = null;
        for (const result of results) {
          const candidate = result.getPose(ref);
          if (!candidate) continue;
          const hitMatrix = new THREE.Matrix4().fromArray(candidate.transform.matrix);
          const normal = new THREE.Vector3(0, 1, 0).transformDirection(hitMatrix);
          // Accept the first valid ARCore hit pose. Some Android WebXR runtimes
          // report hit-pose orientation axes differently, so a strict floor
          // normal threshold can suppress every reticle even when tracking works.
          floorPose = { candidate, hitMatrix, normal };
          break;
        }
        if (floorPose) {
          lastFloorMatrix = floorPose.hitMatrix.clone();
          lastFloorAt = performance.now();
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
          // Reuse the last confirmed floor pose for a short tracking hiccup.
          // Never invent a floor point: this matrix only comes from a real hit-test.
          const recentFloor = lastFloorMatrix && performance.now() - lastFloorAt < 1500;
          if (recentFloor) {
            reticle.visible = true;
            reticle.position.setFromMatrixPosition(lastFloorMatrix);
            reticle.quaternion.setFromRotationMatrix(lastFloorMatrix);
            if (placeRequested) {
              placeRequested = false;
              model.position.copy(reticle.position);
              const viewerPose = frame.getViewerPose(viewerSpace);
              const viewMatrix = viewerPose?.transform?.matrix;
              if (viewMatrix) {
                const viewerForward = new THREE.Vector3(0, 0, -1).transformDirection(new THREE.Matrix4().fromArray(viewMatrix));
                viewerForward.y = 0;
                if (viewerForward.lengthSq() > 0.0001) {
                  viewerForward.normalize();
                  model.quaternion.setFromAxisAngle(up, Math.atan2(-viewerForward.x, -viewerForward.z));
                } else model.quaternion.identity();
              } else model.quaternion.identity();
              hasPlacement = selected >= 0;
              model.visible = hasPlacement;
              setPlaced(true);
              setMessage(selected >= 0 ? 'Character placed. Tap Reposition to move it.' : 'Choose a character to say hello.');
              if (selected >= 0) playGreeting();
            }
          } else {
            reticle.visible = false;
          }
          // Keep a tap queued while hit-test results briefly disappear. ARCore
          // can drop a frame while tracking adjusts; clearing the request on
          // the very next empty frame made taps appear to do nothing.
          if (placeRequested && performance.now() - placeRequestedAt > 5000) {
            placeRequested = false;
            setMessage('I could not lock onto a floor point yet. Aim at a clear, well-lit floor and tap Place again.');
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
      renderer, model, loadCharacter, requestPlacement,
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
          <footer>HELLO AR <span>01 / 02</span></footer>
        </section>
      ) : !started ? (
        <section className="welcome mobile-welcome">
          <header><span className="brandmark">h.</span><span>HELLO AR</span></header>
          <div className="hero compact">
            <h1>Make room<br />for <em>hello.</em></h1>
            <button className="start" onClick={enterAR}>Hello AR <span>↗</span></button>
            {message && <small className="notice">{message}</small>}
          </div>
          <footer>POINT · PLACE · SAY HELLO <span>01 / 02</span></footer>
        </section>
      ) : (
        <>
          <div className="ar-top"><span>HELLO AR</span><button onClick={() => api.current.renderer?.xr.getSession()?.end()}>Exit</button></div>
          <div className="tip">{placed ? message : 'Tap a spot on the floor to place your character'}</div>
          <div className="controls">
            <button onClick={() => api.current.requestPlacement?.()}>Place</button>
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
