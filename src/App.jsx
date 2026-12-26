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
  const viewerRef = useRef(null);
  const audioRef = useRef(null);
  const arLaunchTimer = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio('/audio/greeting.mp3');
    audioRef.current.preload = 'auto';
    return () => audioRef.current?.pause();
  }, []);

  // A fresh viewer per character prevents stale load and AR capability state.
  useEffect(() => {
    const viewer = viewerRef.current;
    setReady(false);
    setArAvailable(false);
    setStatus('Loading character…');
    if (!viewer) return;

    viewer.setAttribute('camera-controls', '');

    const onLoad = () => {
      const dimensions = viewer.getDimensions?.();
      viewer.dataset.sourceHeight = String(dimensions?.y || 0);
      setArAvailable(true);
      setReady(true);
      setStatus('Character ready. Tap “Place in my room” once, then tap the floor when the AR camera opens.');
    };
    const onError = () => {
      setReady(false);
      setArAvailable(false);
      setStatus('This character could not load. Check your connection and try selecting it again.');
    };
    const onARStatus = event => {
      const next = event.detail?.status;
      if (next === 'session-started' || next === 'failed') clearTimeout(arLaunchTimer.current);
      if (next === 'session-started') setStatus('AR camera opened. Move your phone slowly, wait for the floor to be detected, then tap the floor once.');
      else if (next === 'object-placed') {
        setStatus('Your character is in the room! Playing the greeting…');
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
          audio.play().catch(() => setStatus('Your character is placed. Your phone blocked automatic audio playback.'));
        }
      } else if (next === 'failed') {
        setStatus('Android could not start AR. Check that the Google app and Google Play Services for AR are enabled and updated, then try again.');
      } else if (next === 'not-presenting') {
        setStatus('AR closed. Your character is ready to place again.');
      }
    };
    viewer.addEventListener('load', onLoad);
    viewer.addEventListener('error', onError);
    viewer.addEventListener('ar-status', onARStatus);
    // If a cached GLB finished before React attached listeners, don't leave
    // the placement control disabled waiting for a load event that already fired.
    if (viewer.loaded) onLoad();
    return () => {
      viewer.removeEventListener('load', onLoad);
      viewer.removeEventListener('error', onError);
      viewer.removeEventListener('ar-status', onARStatus);
      clearTimeout(arLaunchTimer.current);
    };
  }, [selected]);

  const choose = index => {
    setSelected((index + characters.length) % characters.length);
    setReady(false);
    setArAvailable(false);
    setStatus('Loading character…');
  };

  const startAR = () => {
    const viewer = viewerRef.current;
    if (!viewer || !ready) return;
    if (!viewer.canActivateAR) {
      setStatus('AR is not available in this browser. Open this page in Chrome and check Google Play Services for AR.');
      return;
    }
    setStatus('Sending the character to Google Scene Viewer…');
    clearTimeout(arLaunchTimer.current);
    arLaunchTimer.current = setTimeout(() => {
      setStatus('Google Scene Viewer did not open. Update or enable the Google app and Google Play Services for AR, then tap the AR cube icon in the model preview.');
    }, 9000);
    try {
      // Keep activation synchronous with the user's tap for Android user-activation rules.
      const result = viewer.activateAR();
      if (result && typeof result.catch === 'function') {
        result.catch(error => {
          clearTimeout(arLaunchTimer.current);
          console.error('Hello AR activation failed:', error);
          setStatus('AR launch failed: ' + (error?.message || 'Android could not open Scene Viewer.'));
        });
      }
    } catch (error) {
      clearTimeout(arLaunchTimer.current);
      console.error('Hello AR activation failed:', error);
      setStatus('AR launch failed: ' + (error?.message || 'Android could not open Scene Viewer.'));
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
            ar
            ar-modes="scene-viewer webxr quick-look"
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
            <button slot="ar-button" type="button" onClick={startAR} disabled={!ready} style={{ ...buttonStyle, opacity: ready ? 1 : .55, position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', boxShadow: '0 4px 18px #0003', zIndex: 5 }}>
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
        </div><div style={{ display: 'flex', gap: 9 }}>
          <button onClick={() => choose(selected - 1)} style={{ ...buttonStyle, flex: 1, background: '#fff', color: '#30372e', border: '1px solid #e3e4dc' }}>← Previous</button>
          <button onClick={() => choose(selected + 1)} style={{ ...buttonStyle, flex: 1, background: '#fff', color: '#30372e', border: '1px solid #e3e4dc' }}>Next →</button>
        </div>

        <p role="status" aria-live="polite" style={{ minHeight: 34, margin: 0, color: '#737b6c', fontSize: 11, lineHeight: 1.5, textAlign: 'center' }}>{status}</p>
        <footer style={{ marginTop: 'auto', paddingTop: 8, fontSize: 9, letterSpacing: 1.2, color: '#81867b' }}>POINT · PLACE · SAY HELLO <span style={{ float: 'right' }}>HELLO AR</span></footer>
      </section>
    </main>
  );
}
