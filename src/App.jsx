import { useEffect, useRef, useState } from 'react';
import './App.css';

const characters = [
  { name: 'Businesswoman', detail: 'Businesswoman 02', file: '/models/characters/Business_Female_02.glb', tone: '#cf795a' },
  { name: 'Businessman', detail: 'Businessman 01', file: '/models/characters/Business_Male_01.glb', tone: '#7786bc' },
  { name: 'Omalucy', detail: 'Omalucy', file: '/models/characters/omalucy.glb', tone: '#83a58a' },
];

const buttonStyle = {
  border: 0, borderRadius: 18, padding: '13px 17px', minHeight: 46,
  background: '#252d25', color: '#fff', fontWeight: 700, fontSize: 13,
  cursor: 'pointer',
};

export default function App() {
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState('Choose a character, then place them in your room.');
  const [ready, setReady] = useState(false);
  const viewerRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio('/audio/greeting.mp3');
    audioRef.current.preload = 'auto';
    return () => audioRef.current?.pause();
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    setReady(false);
    setStatus('Loading character…');
    if (!viewer) return;
    // React may not forward boolean attributes reliably to this custom element.
    // Set AR directly, as in the original working Google Model Viewer integration.
    viewer.setAttribute('ar', '');
    viewer.setAttribute('camera-controls', '');
    viewer.setAttribute('animation-name', 'Hello Greeting');
    viewer.setAttribute('autoplay', '');
    viewer.setAttribute('animation-name', 'Hello Wave');
    let waveFrame = 0;
    const startOmalucyWave = () => {
      if (!character.file.includes('omalucy')) return;
      // Omalucy has a rig but no embedded clip. Animate its right-arm bones
      // inside Model Viewer's scene while the model is displayed in WebXR.
      const sceneKey = Object.getOwnPropertySymbols(viewer).find(key => key.description === 'scene');
      const modelScene = sceneKey ? viewer[sceneKey] : null;
      const modelRoot = modelScene?.model?.children?.find(child => child.name === 'ModelContainer') || modelScene?.model;
      if (!modelRoot?.traverse) return;
      let arm = null;
      let forearm = null;
      modelRoot.traverse(node => {
        if (node.name === 'RightArm') arm = node;
        if (node.name === 'RightForeArm') forearm = node;
      });
      if (!arm?.quaternion || !forearm?.quaternion) return;
      const armRest = [arm.quaternion.x, arm.quaternion.y, arm.quaternion.z, arm.quaternion.w];
      const foreRest = [forearm.quaternion.x, forearm.quaternion.y, forearm.quaternion.z, forearm.quaternion.w];
      const multiply = (a, b) => {
        const [x, y, z, w] = a, [X, Y, Z, W] = b;
        return [w*X+x*W+y*Z-z*Y, w*Y-x*Z+y*W+z*X, w*Z+x*Y-y*X+z*W, w*W-x*X-y*Y-z*Z];
      };
      const axisAngle = (axis, angle) => {
        const half = angle / 2, sin = Math.sin(half);
        return [axis[0]*sin, axis[1]*sin, axis[2]*sin, Math.cos(half)];
      };
      const started = performance.now();
      const tick = now => {
        const phase = ((now - started) / 1000) % 4;
        const lift = phase < 0.5 ? phase / 0.5 : phase < 3.5 ? 1 : (4 - phase) / 0.5;
        const wave = phase >= 0.75 && phase <= 3.2 ? Math.sin((phase - 0.75) * Math.PI * 4) * 0.5 : 0;
        const a = multiply(armRest, axisAngle([0, 0, 1], -0.95 * lift));
        const f = multiply(foreRest, axisAngle([0, 1, 0], wave));
        arm.quaternion.set(a[0], a[1], a[2], a[3]).normalize();
        forearm.quaternion.set(f[0], f[1], f[2], f[3]).normalize();
        modelRoot.updateMatrixWorld?.(true);
        modelScene.queueRender?.();
        waveFrame = requestAnimationFrame(tick);
      };
      waveFrame = requestAnimationFrame(tick);
    };
    const onLoad = () => {
      setReady(true);
      setStatus('Character ready. Tap “Place in my room” to open Google AR.');
      startOmalucyWave();
    };
    const onError = () => {
      setReady(false);
      setStatus('This character could not load. Check your connection and try selecting it again.');
    };
    const onARStatus = event => {
      const next = event.detail?.status;
      if (next === 'session-started') {
        setStatus('AR camera opened. Move your phone slowly, then tap the floor to place your character.');
      } else if (next === 'object-placed') {
        setStatus('Your character is in the room! Playing the greeting…');
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
          audio.play().catch(() => setStatus('Your character is placed. Tap “Say hello” to hear the greeting.'));
        }
      } else if (next === 'failed') {
        setStatus('Google AR could not start. Your 3D character is still available here.');
      } else if (next === 'not-presenting') {
        setStatus('AR closed. Your character is ready again.');
      }
    };
    viewer.addEventListener('load', onLoad);
    viewer.addEventListener('error', onError);
    viewer.addEventListener('ar-status', onARStatus);
    if (viewer.loaded) onLoad();
    return () => {
      viewer.removeEventListener('load', onLoad);
      viewer.removeEventListener('error', onError);
      viewer.removeEventListener('ar-status', onARStatus);
      if (waveFrame) cancelAnimationFrame(waveFrame);
    };
  }, [selected]);

  const choose = index => {
    const next = (index + characters.length) % characters.length;
    setSelected(next);
    setReady(false);
    setStatus('Loading character…');
  };

  const startAR = () => {
    const viewer = viewerRef.current;
    if (!viewer) {
      setStatus('The 3D character is still loading. Please wait a moment.');
      return;
    }
    try {
      // Start the embedded skeletal wave and greeting from this same user gesture.
      viewer.play?.();
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
        audio.play().catch((error) => {
          console.warn('Greeting audio was blocked:', error);
        });
      }
      setStatus('Opening Google AR…');
      // Must be called directly in this tap handler to preserve Android user activation.
      const result = viewer.activateAR();
      if (result && typeof result.catch === 'function') {
        result.catch((error) => {
          console.error('Google AR could not start:', error);
          setStatus('Google AR could not open. Check that Google Play Services for AR is installed and enabled in Chrome.');
        });
      }
    } catch (error) {
      console.error('Google AR could not start:', error);
      setStatus('Google AR could not open. Check that Google Play Services for AR is installed and enabled in Chrome.');
    }
  };

  const character = characters[selected];

  return (
    <main className="app" style={{ minHeight: '100svh', height: 'auto', overflow: 'auto', background: '#f2efe9', color: '#20231f' }}>
      <section style={{ width: '100%', maxWidth: 620, minHeight: '100svh', margin: '0 auto', padding: '18px 18px 24px', display: 'flex', flexDirection: 'column', gap: 15 }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, letterSpacing: 2, fontWeight: 800 }}>
          <span style={{ background: '#222a23', color: '#c4ef85', borderRadius: '50%', width: 35, height: 35, display: 'grid', placeItems: 'center', fontSize: 22 }}>h.</span>
          <span>HELLO AR</span>
        </header>

        <div style={{ marginTop: 12 }}>
          <h1 style={{ fontFamily: 'Georgia,serif', fontSize: 'clamp(48px, 12vw, 68px)', lineHeight: .98, letterSpacing: -3, fontWeight: 400, margin: '0 0 10px', color: '#20231f' }}>
            Make room<br />for <em style={{ color: '#73904f' }}>hello.</em>
          </h1>
          <p style={{ color: '#666d63', fontSize: 13, lineHeight: 1.5 }}>Choose someone to bring into your space.</p>
        </div>

        <div style={{ position: 'relative', width: '100%', height: 'min(49svh, 440px)', minHeight: 290, borderRadius: 24, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%, #e4e9df, #d4dbce)', boxShadow: '0 12px 35px #20231f1c' }}>
          <model-viewer
            ref={viewerRef}
            key={character.file}
            src={character.file}
            alt={character.detail + ' 3D character'}
            touch-action="pan-y"
            shadow-intensity="1"
            exposure="1"
            environment-image="neutral"
            interaction-prompt="auto"
            loading="eager"
            reveal="auto"
            ar-modes="webxr scene-viewer quick-look"
            ar-placement="floor"
            ar-scale="auto"
            style={{ width: '100%', height: '100%', backgroundColor: 'transparent', '--poster-color': 'transparent' }}
          />
          <button type="button" onClick={startAR} style={{ ...buttonStyle, opacity: 1, position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', boxShadow: '0 4px 18px #0003', zIndex: 5 }}>
            Place in my room ↗
          </button>
          {!ready && <div style={{ position: 'absolute', top: 14, left: 14, right: 14, pointerEvents: 'none', color: '#53604c', fontSize: 11, textAlign: 'center' }}>Loading {character.detail}…</div>}
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
          <strong style={{ fontFamily: 'Georgia,serif', fontSize: 23, fontWeight: 400 }}>{character.name}</strong>
          <span style={{ color: '#858b80', fontSize: 10 }}>{selected + 1} / {characters.length} · DRAG TO ROTATE</span>
        </div>

        <div style={{ display: 'flex', gap: 9, overflowX: 'auto', padding: '2px 1px 5px' }}>
          {characters.map((item, index) => (
            <button key={item.file} onClick={() => choose(index)} aria-pressed={selected === index} style={{
              flex: '1 0 0', minWidth: 90, border: selected === index ? '2px solid #758f53' : '1px solid #e3e4dc',
              borderRadius: 16, background: selected === index ? '#e6ecdf' : '#fff9', padding: '12px 7px',
              color: '#30372e', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 7, cursor: 'pointer'
            }}>
              <span style={{ width: 38, height: 38, borderRadius: 13, background: item.tone, display: 'grid', placeItems: 'center', color: '#fff', fontSize: 17 }}>{item.name === 'Omalucy' ? 'O' : item.name === 'Businessman' ? 'B' : 'W'}</span>
              <strong style={{ fontSize: 10 }}>{item.name}</strong>
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 9 }}>
          <button onClick={() => {
            const audio = audioRef.current;
            if (!audio) return;
            audio.pause();
            audio.currentTime = 0;
            audio.play().then(() => setStatus('Playing the Hello AR greeting.')).catch(() => setStatus('Tap again to allow the greeting audio to play.'));
          }} style={{ ...buttonStyle, flex: 1, background: '#e2e8da', color: '#30372e' }}>Say hello 🔊</button>
        </div>
        <div style={{ display: 'flex', gap: 9 }}>
          <button onClick={() => {
            const viewer = viewerRef.current;
            viewer?.play?.();
            const audio = audioRef.current;
            if (!audio) return;
            audio.pause();
            audio.currentTime = 0;
            audio.play().then(() => setStatus('Playing the Hello AR greeting.')).catch(() => setStatus('Tap again to allow the greeting audio to play.'));
          }} style={{ ...buttonStyle, flex: 1, background: '#e2e8da', color: '#30372e' }}>Say hello 🔊</button>
        </div>
        <div style={{ display: 'flex', gap: 9 }}>
          <button onClick={() => choose(selected - 1)} style={{ ...buttonStyle, flex: 1, background: '#fff', color: '#30372e', border: '1px solid #e3e4dc' }}>← Previous</button>
          <button onClick={() => choose(selected + 1)} style={{ ...buttonStyle, flex: 1, background: '#fff', color: '#30372e', border: '1px solid #e3e4dc' }}>Next →</button>
        </div>

        <p role="status" aria-live="polite" style={{ minHeight: 34, margin: 0, color: '#737b6c', fontSize: 11, lineHeight: 1.5, textAlign: 'center' }}>{status}</p>
        <footer style={{ marginTop: 'auto', paddingTop: 8, fontSize: 9, letterSpacing: 1.2, color: '#81867b' }}>POINT · PLACE · SAY HELLO <span style={{ float: 'right' }}>HELLO AR</span></footer>
      </section>


    </main>
  );
}
