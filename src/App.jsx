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
  const [arAvailable, setArAvailable] = useState(false);
  const [orientation, setOrientation] = useState('0deg 0deg 0deg');
  const viewerRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio('/audio/greeting.mp3');
    audioRef.current.preload = 'auto';
    const viewer = viewerRef.current;
    if (!viewer) return;
    // React treats unknown custom-element boolean props inconsistently; set these
    // boolean attributes directly so Model Viewer receives them as real attributes.
    viewer.setAttribute('ar', '');
    viewer.setAttribute('camera-controls', '');

    const onLoad = async () => {
      try {
        // The source GLBs were previously normalized to human height in Three.js.
        // Reapply that same 1.68 m target through Model Viewer's public scale API.
        viewer.scale = '1 1 1';
        await viewer.updateComplete;
        const sourceDimensions = viewer.getDimensions?.();
        viewer.dataset.sourceDimensions = JSON.stringify(sourceDimensions);
        // These character exports are Z-up rather than glTF's usual Y-up.
        // Rotate Z into the vertical axis before calculating their life size.
        if (sourceDimensions?.z > sourceDimensions.y * 1.25 &&
            sourceDimensions.z > sourceDimensions.x) {
          viewer.dataset.orientationCorrected = 'true';
          setOrientation('0deg -90deg 0deg');
          viewer.setAttribute('orientation', '0deg -90deg 0deg');
          await viewer.updateComplete;
        } else {
          viewer.dataset.orientationCorrected = 'false';
        }
        const dimensions = viewer.getDimensions?.();
        const longestAxis = dimensions
          ? Math.max(dimensions.x, dimensions.y, dimensions.z)
          : 0;
        if (longestAxis > 0) {
          const uniformScale = (1.68 / longestAxis).toFixed(5);
          viewer.scale = `${uniformScale} ${uniformScale} ${uniformScale}`;
          await viewer.updateComplete;
          viewer.updateFraming?.();
        }
      } catch (error) {
        console.warn('Could not normalize character scale; using the GLB source scale.', error);
      }
      const supportsAR = Boolean(viewer.canActivateAR);
      setArAvailable(supportsAR);
      setReady(true);
      setStatus(supportsAR
        ? 'Character ready at life size. Tap “Place in my room” to position them on the floor.'
        : '3D character ready at life size. AR is not available in this browser/device; try Chrome on an ARCore Android phone or Safari on iPhone.');
    };
    const onError = () => {
      setReady(false);
      setArAvailable(false);
      setStatus('This character could not load. Check that its GLB file is available, then try another character.');
    };
    const onARStatus = event => {
      const next = event.detail?.status;
      if (next === 'session-started') setStatus('AR is open. Move your phone slowly and tap the floor to place your character.');
      else if (next === 'object-placed') {
        setStatus('Your character is in the room! Playing the greeting…');
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
          audio.play().catch(() => setStatus('Your character is placed. Tap “Say hello” to hear the greeting.'));
        }
      }
      else if (next === 'failed') setStatus('AR could not start on this device. Check camera permission and AR support; the 3D preview remains available.');
      else if (next === 'not-presenting') setStatus('3D preview ready. You can enter AR again whenever you like.');
    };
    viewer.addEventListener('load', onLoad);
    viewer.addEventListener('error', onError);
    viewer.addEventListener('ar-status', onARStatus);
    return () => {
      viewer.removeEventListener('load', onLoad);
      viewer.removeEventListener('error', onError);
      viewer.removeEventListener('ar-status', onARStatus);
      audioRef.current?.pause();
    };
  }, []);

  const choose = index => {
    setSelected((index + characters.length) % characters.length);
    setReady(false);
    setArAvailable(false);
    setOrientation('0deg 0deg 0deg');
    if (viewerRef.current) {
      viewerRef.current.scale = '1 1 1';
      viewerRef.current.setAttribute('orientation', '0deg 0deg 0deg');
    }
    setStatus('Loading character…');
  };

  const placeInRoom = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (!ready) {
      setStatus('Wait for the character to finish loading before opening AR.');
      return;
    }
    if (typeof viewer.activateAR === 'function' && arAvailable) {
      try {
        viewer.activateAR();
      } catch (error) {
        console.error('Could not launch model-viewer AR:', error);
        setStatus('AR could not start. Check camera permission and device AR support.');
      }
    } else {
      setStatus('AR is unavailable on this device/browser. The 3D character preview and greeting still work.');
    }
  };

  const sayHello = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    try {
      await audio.play();
      setStatus('Playing the Hello AR greeting.');
    } catch (error) {
      console.error('Greeting audio could not play:', error);
      setStatus('Tap Say hello again to allow audio playback.');
    }
  };

  const character = characters[selected];

  return (
    <main className="app" style={{ minHeight: '100svh', height: 'auto', overflow: 'auto', background: '#f2efe9', color: '#20231f' }}>
      <section style={{ width: '100%', maxWidth: 620, minHeight: '100svh', margin: '0 auto', padding: '18px 18px 24px', display: 'flex', flexDirection: 'column', gap: 15 }}>
        <header style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, letterSpacing: 2, fontWeight: 800 }}>
          <span style={{ background: '#222a23', color: '#c4ef85', borderRadius: '50%', width: 35, height: 35, display: 'grid', placeItems: 'center', fontSize: 22 }}>h.</span>
          <span>HELLO AR</span>
          <span style={{ marginLeft: 'auto', color: '#888d83', fontSize: 9 }}>FREE WEB AR</span>
        </header>

        <div style={{ marginTop: 12 }}>
          <h1 style={{ fontFamily: 'Georgia,serif', fontSize: 'clamp(48px, 12vw, 68px)', lineHeight: .98, letterSpacing: -3, fontWeight: 400, margin: '0 0 10px', color: '#20231f' }}>
            Make room<br />for <em style={{ color: '#73904f' }}>hello.</em>
          </h1>
          <p style={{ color: '#666d63', fontSize: 13, lineHeight: 1.5 }}>Choose someone to bring into your space.</p>
        </div>

        <div style={{ position: 'relative', width: '100%', height: 'min(49svh, 440px)', minHeight: 290, borderRadius: 24, overflow: 'hidden', background: 'radial-gradient(ellipse at 50% 40%, #e4e9df, #d4dbce)', boxShadow: '0 12px 35px #20231f1c' }}>
          <model-viewer
            ref={element => {
              viewerRef.current = element;
              if (element) element.setAttribute('orientation', orientation);
            }}
            src={character.file}
            alt={character.detail + ' 3D character'}
            ar-modes="webxr scene-viewer quick-look"
            ar-placement="floor"
            ar-scale="auto"
            touch-action="pan-y"
            shadow-intensity="1"
            exposure="1"
            environment-image="neutral"
            interaction-prompt="auto"
            loading="eager"
            reveal="auto"
            style={{ width: '100%', height: '100%', backgroundColor: 'transparent', '--poster-color': 'transparent' }}
          >
            <button slot="ar-button" disabled={!ready || !arAvailable} style={{ ...buttonStyle, opacity: ready && arAvailable ? 1 : .55, position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', boxShadow: '0 4px 18px #0003' }}>
              Place in my room ↗
            </button>
          </model-viewer>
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
          <button onClick={placeInRoom} disabled={!ready || !arAvailable} style={{ ...buttonStyle, opacity: ready && arAvailable ? 1 : .55 }}>Place in my room ↗</button>
          <button onClick={sayHello} style={{ ...buttonStyle, background: '#e2e8da', color: '#293226' }}>Say hello</button>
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
