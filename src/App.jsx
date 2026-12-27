import { useEffect, useRef, useState } from 'react';
import './App.css';
import { configureHelloAR, setHelloARCharacter, startHelloAR, stopHelloAR } from './hello-ar-xr.js';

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
  const [arActive, setArActive] = useState(false);
  const viewerRef = useRef(null);
  const arCanvasRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio('/audio/greeting.mp3');
    audioRef.current.preload = 'auto';
    configureHelloAR({
      onStatus: setStatus,
      onPlaced: () => {
        const audio = audioRef.current;
        if (audio) {
          audio.pause();
          audio.currentTime = 0;
          audio.play().catch(() => setStatus('Your character is placed. Tap the greeting sound if audio is blocked.'));
        }
      },
    });
    return () => {
      audioRef.current?.pause();
      stopHelloAR();
    };
  }, []);

  useEffect(() => {
    const viewer = viewerRef.current;
    setReady(false);
    setStatus('Loading character…');
    if (!viewer) return;
    viewer.setAttribute('camera-controls', '');
    const onLoad = () => {
      setReady(true);
      setStatus('Character ready. Tap “Place in my room” to start AR.');
    };
    const onError = () => {
      setReady(false);
      setStatus('This character could not load. Check your connection and try selecting it again.');
    };
    viewer.addEventListener('load', onLoad);
    viewer.addEventListener('error', onError);
    if (viewer.loaded) onLoad();
    return () => {
      viewer.removeEventListener('load', onLoad);
      viewer.removeEventListener('error', onError);
    };
  }, [selected]);

  const choose = index => {
    const next = (index + characters.length) % characters.length;
    setSelected(next);
    setHelloARCharacter(characters[next].file);
    setReady(false);
    setStatus('Loading character…');
  };

  const startAR = () => {
    try {
      setHelloARCharacter(characters[selected].file);
      setStatus('Starting 8th Wall AR…');
      startHelloAR(arCanvasRef.current);
      setArActive(true);
    } catch (error) {
      console.error('Hello AR could not start:', error);
      setStatus(error?.message || 'AR could not start. Please try again.');
    }
  };

  const closeAR = () => {
    stopHelloAR();
    setArActive(false);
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
          <button onClick={() => choose(selected - 1)} style={{ ...buttonStyle, flex: 1, background: '#fff', color: '#30372e', border: '1px solid #e3e4dc' }}>← Previous</button>
          <button onClick={() => choose(selected + 1)} style={{ ...buttonStyle, flex: 1, background: '#fff', color: '#30372e', border: '1px solid #e3e4dc' }}>Next →</button>
        </div>

        <p role="status" aria-live="polite" style={{ minHeight: 34, margin: 0, color: '#737b6c', fontSize: 11, lineHeight: 1.5, textAlign: 'center' }}>{status}</p>
        <footer style={{ marginTop: 'auto', paddingTop: 8, fontSize: 9, letterSpacing: 1.2, color: '#81867b' }}>POINT · PLACE · SAY HELLO <span style={{ float: 'right' }}>HELLO AR</span></footer>
      </section>

      <div
        aria-hidden={!arActive}
        style={{
          display: 'block',
          position: 'fixed',
          inset: 0,
          zIndex: 100,
          background: '#111',
          touchAction: 'none',
          opacity: arActive ? 1 : 0,
          pointerEvents: arActive ? 'auto' : 'none',
          // Keep the camera canvas laid out before XR8.run() is called.
          // Initializing WebGL while its canvas is display:none can leave a black feed.
        }}
      >
        <canvas ref={arCanvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />
        <div style={{ position: 'absolute', top: 'max(16px, env(safe-area-inset-top))', left: 16, right: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 2, pointerEvents: 'none', color: '#fff', fontSize: 12, letterSpacing: 1.5 }}>
          <strong>HELLO AR</strong>
          <button onClick={closeAR} style={{ ...buttonStyle, pointerEvents: 'auto', background: '#ffffffed', color: '#20231f' }}>Close AR ✕</button>
        </div>
        <div style={{ position: 'absolute', left: 20, right: 20, bottom: 'max(24px, env(safe-area-inset-bottom))', textAlign: 'center', color: '#fff', textShadow: '0 1px 5px #000', fontSize: 13, zIndex: 2, pointerEvents: 'none' }}>
          Move your phone slowly, then tap a point on the floor to place {character.name}.
        </div>
      </div>
    </main>
  );
}
