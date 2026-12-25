import { useState, useEffect, useRef } from 'react';
import './App.css';

const cast = [
  { name: 'Businesswoman 02', short: 'Businesswoman', color: '#cf795a', url: '/models/characters/Business_Female_02.glb' },
  { name: 'Businessman 01', short: 'Businessman', color: '#7786bc', url: '/models/characters/Business_Male_01.glb' },
  { name: 'Omalucy', short: 'Omalucy', color: '#83a58a', url: '/models/characters/omalucy.glb' },
];

export default function App() {
  const [selected, setSelected] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [started, setStarted] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState(false);
  const [supported, setSupported] = useState(null);
  const [previewStatus, setPreviewStatus] = useState('');
  const [previewReady, setPreviewReady] = useState(false);
  const [previewEpoch, setPreviewEpoch] = useState(0);
  const video = useRef(null);
  const previewHost = useRef(null);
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

  // One persistent WebGL renderer for the entire character picker.
  const previewApi = useRef({});
  useEffect(() => {
    console.log('[HelloAR] preview renderer effect', { cameraOpen, hasHost: Boolean(previewHost.current) });
    if (!cameraOpen) return;
    let cancelled = false;
    let renderer, THREE, scene, camera, resizeHandler;
    (async () => {
      try {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (cancelled) return;
        console.log('[HelloAR] preview host after paint', Boolean(previewHost.current));
        if (!previewHost.current) throw new Error('Character preview container was not mounted');
        setPreviewStatus('Preparing 3D character preview…');
        THREE = await import('three');
        if (cancelled) return;
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(34, 1, 0.01, 30);
        camera.position.set(0, 0.85, 3.2);
        camera.lookAt(0, 0.78, 0);
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setClearColor(0x000000, 0);
        if (!previewHost.current) throw new Error('Character preview container disappeared');
        previewHost.current.appendChild(renderer.domElement);
        console.log('[HelloAR] preview WebGL canvas attached');
        scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 2.2));
        const key = new THREE.DirectionalLight(0xffffff, 2.2);
        key.position.set(2, 4, 3);
        scene.add(key);
        resizeHandler = () => {
          if (!renderer || !camera || !previewHost.current) return;
          const w = previewHost.current.clientWidth || 1;
          const h = previewHost.current.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        resizeHandler();
        previewApi.current = { THREE, scene, renderer, camera, model: null, token: 0 };
        setPreviewReady(true);
        renderer.setAnimationLoop(() => { if (!started) renderer.render(scene, camera); });
        window.addEventListener('resize', resizeHandler);
      } catch (error) {
        console.error('Preview renderer failed', error);
        if (!cancelled) setPreviewStatus(`3D preview unavailable: ${error?.message || 'renderer error'}`);
      }
    })();
    return () => {
      cancelled = true;
      window.removeEventListener('resize', resizeHandler);
      const api = previewApi.current;
      api.token++;
      if (api.model) {
        api.scene.remove(api.model);
        api.model.traverse(o => {
          o.geometry?.dispose();
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material?.dispose();
        });
      }
      renderer?.setAnimationLoop(null);
      renderer?.dispose();
      renderer?.domElement.remove();
      previewApi.current = {};
      setPreviewReady(false);
    };
  }, [cameraOpen, previewEpoch]);

  useEffect(() => {
    const api = previewApi.current;
    if (!cameraOpen || started || !previewReady || !api.renderer || !api.THREE) return;
    const token = ++api.token;
    if (api.model) {
      api.scene.remove(api.model);
      api.model.traverse(o => {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material?.dispose();
      });
      api.model = null;
    }
    if (selected < 0) {
      setPreviewStatus('Choose a character to preview');
      return;
    }
    let cancelled = false;
    setPreviewStatus('Loading character…');
    (async () => {
      try {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/libs/meshopt_decoder.module.js'),
        ]);
        if (cancelled || token !== api.token) return;
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        // GLTFLoader handles GLB fetching, Meshopt decompression and embedded WebP
        // textures together. Using loadAsync avoids manually parsing a buffer with
        // an incorrect base path on mobile browsers.
        await MeshoptDecoder.ready;
        if (cancelled || token !== api.token) return;
        const gltf = await loader.loadAsync(new URL(cast[selected].url, location.origin).href);
        if (cancelled || token !== api.token) return;
        const root = gltf.scene;
        root.traverse(o => {
          if (o.isMesh) {
            o.frustumCulled = false;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.filter(Boolean).forEach(material => {
              material.side = api.THREE.DoubleSide;
              material.needsUpdate = true;
            });
          }
        });
        root.updateMatrixWorld(true);
        const bounds = new api.THREE.Box3().setFromObject(root);
        const size = bounds.getSize(new api.THREE.Vector3());
        const height = size.y || Math.max(size.x, size.z) || 1;
        if (!Number.isFinite(height) || height <= 0) throw new Error('Character model has invalid dimensions');
        const scale = 1.5 / height;
        root.scale.setScalar(scale);
        root.position.set(
          -((bounds.min.x + bounds.max.x) / 2) * scale,
          -bounds.min.y * scale,
          -((bounds.min.z + bounds.max.z) / 2) * scale
        );
        // Fit the full character inside the portrait camera preview.
        const fittedBounds = new api.THREE.Box3().setFromObject(root);
        const fittedSize = fittedBounds.getSize(new api.THREE.Vector3());
        const aspect = Math.max(0.45, (previewHost.current?.clientWidth || 1) / (previewHost.current?.clientHeight || 1));
        const vFov = api.camera.fov * Math.PI / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
        const distance = Math.max(
          fittedSize.y / (2 * Math.tan(vFov / 2)),
          fittedSize.x / (2 * Math.tan(hFov / 2))
        ) * 1.22;
        api.camera.position.set(0, fittedSize.y * 0.52, Math.max(2.2, distance));
        api.camera.lookAt(0, fittedSize.y * 0.48, 0);
        api.camera.near = 0.01;
        api.camera.far = Math.max(30, distance * 5);
        api.camera.updateProjectionMatrix();
        api.scene.add(root);
        api.model = root;
        api.renderer.render(api.scene, api.camera);
        setPreviewStatus('');
      } catch (error) {
        console.error('Preview loader failed', error);
        if (!cancelled && token === api.token) setPreviewStatus(error?.message || '3D preview unavailable');
      }
    })();
    return () => { cancelled = true; };
  }, [cameraOpen, previewReady, selected, started]);

  const disposePreviewRenderer = () => {
    const current = previewApi.current;
    if (current.model) {
      current.scene.remove(current.model);
      current.model.traverse(o => {
        o.geometry?.dispose();
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material?.dispose();
      });
    }
    current.renderer?.setAnimationLoop(null);
    current.renderer?.dispose();
    current.renderer?.domElement.remove();
    previewApi.current = {};
    setPreviewReady(false);
  };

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

    let THREE, GLTFLoader, session;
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
    disposePreviewRenderer();
    setStarted(true);
    setMessage('Move your phone slowly to find the floor.');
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

    const ring = new THREE.Mesh(new THREE.RingGeometry(.12, .16, 32), new THREE.MeshBasicMaterial({ color: 0xb7f36b, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.matrixAutoUpdate = false;
    ring.visible = false;
    scene.add(ring);

    const model = new THREE.Group();
    scene.add(model);
    let mixer, hit, ref, loadToken = 0, pose = null;

    const loadCharacter = index => {
      const token = ++loadToken;
      pose = null;
      model.clear();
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
        root.scale.setScalar(1.68 / height);
        root.position.set(-((box.min.x + box.max.x) / 2), -box.min.y * 1.68 / height, -((box.min.z + box.max.z) / 2));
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
        const originals = Object.fromEntries(Object.entries(bones).filter(([, b]) => b).map(([k, b]) => [k, b.quaternion.clone()]));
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
      const session = renderer.xr.getSession();
      const viewer = await session.requestReferenceSpace('viewer');
      hit = await session.requestHitTestSource({ space: viewer });
      ref = await session.requestReferenceSpace('local');
    });
    renderer.xr.addEventListener('sessionend', () => {
      hit = null;
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('pointerdown', tap);
      renderer.dispose();
      renderer.domElement.remove();
      if (api.current.renderer === renderer) api.current = {};
      setStarted(false);
      setPlaced(false);
      setCameraOpen(true);
      setMessage('');
      setPreviewEpoch(value => value + 1);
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

    // The session was requested synchronously in the original button gesture.
    // Attach it only after all lifecycle listeners are registered.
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

    const tap = () => {
      if (!renderer.xr.isPresenting || !ring.visible) return;
      model.position.setFromMatrixPosition(ring.matrix);
      model.quaternion.setFromRotationMatrix(ring.matrix);
      setPlaced(true);
      if (selected >= 0) {
        setMessage('Hi! Just testing this by Chioma.');
        playGreeting();
      } else {
        setMessage('Choose a character to say hello.');
      }
    };
    renderer.domElement.addEventListener('pointerdown', tap);
    renderer.setAnimationLoop((_, frame) => {
      if (frame && hit && ref) {
        const results = frame.getHitTestResults(hit);
        if (results.length) { ring.visible = true; ring.matrix.fromArray(results[0].getPose(ref).transform.matrix); }
        else ring.visible = false;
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
      <div className="scene" ref={host} />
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
          <header><span className="brandmark">h.</span><span>HELLO AR</span><span className="live">YOUR SPACE, REIMAGINED</span></header>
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
            <div className="character-live-preview" ref={previewHost} aria-label="Selected character preview">{previewStatus && <span>{previewStatus}</span>}</div>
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
              {!started && <button onClick={enterAR}>Start AR</button>}
              <button onClick={() => chooseCharacter(selected < 0 ? 0 : (selected + 1) % cast.length)}>Next</button>
              <button onClick={() => { setPlaced(false); if (started) api.current.model?.clear(); }}>Reposition</button>
              <button onClick={() => { setPlaced(false); api.current.model?.clear(); audio.current?.pause(); }}>Remove</button>
              <button onClick={playGreeting}>Say hello</button>
              {started && <button onClick={() => api.current.renderer?.xr.getSession()?.end()}>Exit AR</button>}
            </div>
            {!started && <small className="hint">Your character stays on this page. Tap Start AR only when you want to place them in your space.</small>}
          </div>
        </section>
      ) : (
        <>
          <div className="ar-top"><span>HELLO AR</span><button onClick={() => api.current.renderer?.xr.getSession()?.end()}>Exit</button></div>
          <div className="tip">{placed ? message : 'Move slowly to find a surface, then tap to place'}</div>
          <div className="controls">
            <button onClick={() => chooseCharacter(selected < 0 ? 0 : (selected + 1) % cast.length)}>Next</button>
            <button onClick={() => setPlaced(false)}>Reposition</button>
            <button onClick={() => { setPlaced(false); api.current.model?.clear(); audio.current?.pause(); }}>Remove</button>
            <button onClick={playGreeting}>Say hello</button>
          </div>
        </>
      )}
    </main>
  );
}
