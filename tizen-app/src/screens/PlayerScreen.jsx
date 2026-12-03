import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../store/AppContext';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import VideoPlayer from '../components/VideoPlayer';

export default function PlayerScreen() {
  const { playerData, goBack } = useApp();
  const [showControls, setShowControls] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [paused, setPaused] = useState(false);
  const hideTimer = useRef(null);

  const { url, title, type } = playerData || {};

  useEffect(() => {
    resetHideTimer();
    return () => clearTimeout(hideTimer.current);
  }, []);

  function resetHideTimer() {
    setShowControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowControls(false), 5000);
  }

  useKeyNav({
    [TV_KEYS.BACK]: () => goBack(),
    [TV_KEYS.ENTER]: () => togglePause(),
    [TV_KEYS.PLAY]: () => { setPaused(false); resetHideTimer(); },
    [TV_KEYS.PAUSE]: () => { setPaused(true); resetHideTimer(); },
    [TV_KEYS.UP]: () => resetHideTimer(),
    [TV_KEYS.DOWN]: () => resetHideTimer(),
    [TV_KEYS.LEFT]: () => { seek(-10); resetHideTimer(); },
    [TV_KEYS.RIGHT]: () => { seek(10); resetHideTimer(); },
    [TV_KEYS.FAST_FWD]: () => { seek(30); resetHideTimer(); },
    [TV_KEYS.REWIND]: () => { seek(-30); resetHideTimer(); },
  }, [paused]);

  function togglePause() {
    setPaused(p => !p);
    resetHideTimer();
    try {
      if (window.webapis?.avplay) {
        paused ? window.webapis.avplay.play() : window.webapis.avplay.pause();
      }
    } catch {}
  }

  function seek(seconds) {
    try {
      if (window.webapis?.avplay) {
        window.webapis.avplay.jumpForward(Math.abs(seconds) * 1000, () => {}, () => {});
      }
    } catch {}
  }

  function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
    return `${m}:${String(sec).padStart(2,'0')}`;
  }

  if (!url) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
        <div style={{ color: '#fff', fontSize: 36 }}>Nenhum vídeo para reproduzir</div>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', background: '#000', position: 'relative' }}>
      <VideoPlayer
        url={url}
        onTimeUpdate={(t) => setCurrentTime(t)}
        onEnd={() => goBack()}
        onError={() => goBack()}
      />

      {/* Controls overlay */}
      <div style={{
        position: 'absolute',
        inset: 0,
        background: showControls ? 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 40%, transparent 70%, rgba(0,0,0,0.5) 100%)' : 'transparent',
        transition: 'all 0.3s ease',
        pointerEvents: 'none',
      }}>
        {showControls && (
          <>
            {/* Top bar */}
            <div style={{
              position: 'absolute',
              top: 0, left: 0, right: 0,
              padding: '48px 80px',
              display: 'flex',
              alignItems: 'center',
              gap: 24,
            }}>
              <button
                onClick={goBack}
                style={{
                  pointerEvents: 'auto',
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: 12,
                  padding: '12px 24px',
                  fontSize: 28,
                  cursor: 'pointer',
                }}
              >
                ← Voltar
              </button>
              <span style={{ fontSize: 36, fontWeight: 700, color: '#fff' }}>{title}</span>
            </div>

            {/* Bottom controls */}
            {type !== 'live' && (
              <div style={{
                position: 'absolute',
                bottom: 0, left: 0, right: 0,
                padding: '48px 80px',
              }}>
                {/* Progress bar */}
                {duration > 0 && (
                  <div style={{ marginBottom: 24 }}>
                    <div style={{
                      height: 6,
                      background: 'rgba(255,255,255,0.2)',
                      borderRadius: 3,
                      overflow: 'hidden',
                    }}>
                      <div style={{
                        height: '100%',
                        width: `${(currentTime / duration) * 100}%`,
                        background: '#e50914',
                        borderRadius: 3,
                        transition: 'width 0.5s linear',
                      }}/>
                    </div>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginTop: 12,
                      fontSize: 24,
                      color: 'rgba(255,255,255,0.7)',
                    }}>
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatTime(duration)}</span>
                    </div>
                  </div>
                )}

                {/* Buttons */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 48 }}>
                  <CtrlBtn label="⏪ -30s" onClick={() => seek(-30)}/>
                  <CtrlBtn label="⏪ -10s" onClick={() => seek(-10)}/>
                  <CtrlBtn label={paused ? '▶' : '⏸'} onClick={togglePause} large/>
                  <CtrlBtn label="+10s ⏩" onClick={() => seek(10)}/>
                  <CtrlBtn label="+30s ⏩" onClick={() => seek(30)}/>
                </div>
              </div>
            )}

            {/* Live indicator */}
            {type === 'live' && (
              <div style={{
                position: 'absolute',
                bottom: 48,
                left: 80,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                background: '#e50914',
                padding: '10px 24px',
                borderRadius: 8,
              }}>
                <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#fff', animation: 'pulse 1s infinite' }}/>
                <span style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>AO VIVO</span>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.3 } }
      `}</style>
    </div>
  );
}

function CtrlBtn({ label, onClick, large }) {
  return (
    <button
      onClick={onClick}
      style={{
        pointerEvents: 'auto',
        background: 'rgba(255,255,255,0.15)',
        border: 'none',
        color: '#fff',
        borderRadius: 12,
        padding: large ? '20px 36px' : '14px 28px',
        fontSize: large ? 36 : 26,
        cursor: 'pointer',
        fontWeight: 700,
      }}
    >
      {label}
    </button>
  );
}
