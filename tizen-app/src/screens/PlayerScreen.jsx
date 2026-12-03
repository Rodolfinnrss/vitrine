import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../store/AppContext';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import VideoPlayer, { pausePlayback, seekBy } from '../components/VideoPlayer';

function pad2(n) {
  return ('0' + n).slice(-2);
}

function formatTime(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s % 60)}` : `${m}:${pad2(s % 60)}`;
}

export default function PlayerScreen() {
  const { playerData, goBack, showToast } = useApp();
  const [showControls, setShowControls] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [paused, setPaused] = useState(false);
  const hideTimer = useRef(null);

  const { url, title, type } = playerData || {};
  const isLive = type === 'live';

  useEffect(() => {
    resetHideTimer();
    return () => clearTimeout(hideTimer.current);
  }, []);

  function resetHideTimer() {
    setShowControls(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowControls(false), 5000);
  }

  function setPausedState(next) {
    setPaused(next);
    pausePlayback(next);
    resetHideTimer();
  }

  function seek(seconds) {
    if (isLive) return;
    seekBy(seconds);
    resetHideTimer();
  }

  useKeyNav({
    [TV_KEYS.BACK]: () => goBack(),
    [TV_KEYS.ENTER]: () => setPausedState(!paused),
    [TV_KEYS.PLAY_PAUSE]: () => setPausedState(!paused),
    [TV_KEYS.PLAY]: () => setPausedState(false),
    [TV_KEYS.PAUSE]: () => setPausedState(true),
    [TV_KEYS.UP]: () => resetHideTimer(),
    [TV_KEYS.DOWN]: () => resetHideTimer(),
    [TV_KEYS.LEFT]: () => seek(-10),
    [TV_KEYS.RIGHT]: () => seek(10),
    [TV_KEYS.FAST_FWD]: () => seek(30),
    [TV_KEYS.REWIND]: () => seek(-30),
  }, [paused, isLive]);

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
        onTimeUpdate={setCurrentTime}
        onDuration={setDuration}
        onEnd={() => goBack()}
        onError={() => {
          showToast('Não foi possível reproduzir o vídeo', 'error');
          goBack();
        }}
      />

      {showControls && (
        <div style={{
          position: 'absolute',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 40%, transparent 70%, rgba(0,0,0,0.5) 100%)',
          pointerEvents: 'none',
        }}>
          <div style={{
            position: 'absolute',
            top: 0, left: 0, right: 0,
            padding: '48px 80px',
            display: 'flex',
            alignItems: 'center',
          }}>
            <button onClick={goBack} style={{ ...ctrlStyle, marginRight: 24 }}>← Voltar</button>
            <span style={{ fontSize: 36, fontWeight: 700, color: '#fff' }}>{title}</span>
          </div>

          {isLive ? (
            <div style={{
              position: 'absolute',
              bottom: 48,
              left: 80,
              display: 'flex',
              alignItems: 'center',
              background: '#e50914',
              padding: '10px 24px',
              borderRadius: 8,
            }}>
              <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#fff', marginRight: 12, animation: 'pulse 1s infinite' }}/>
              <span style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>AO VIVO</span>
            </div>
          ) : (
            <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: '48px 80px' }}>
              {duration > 0 && (
                <div style={{ marginBottom: 24 }}>
                  <div style={{ height: 6, background: 'rgba(255,255,255,0.2)', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.min(100, (currentTime / duration) * 100)}%`,
                      background: '#e50914',
                      transition: 'width 0.5s linear',
                    }}/>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: 24, color: 'rgba(255,255,255,0.7)' }}>
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <button style={ctrlStyle} onClick={() => seek(-30)}>-30s</button>
                <button style={ctrlStyle} onClick={() => seek(-10)}>-10s</button>
                <button style={{ ...ctrlStyle, fontSize: 36, padding: '16px 40px' }} onClick={() => setPausedState(!paused)}>
                  {paused ? '▶' : '❚❚'}
                </button>
                <button style={ctrlStyle} onClick={() => seek(10)}>+10s</button>
                <button style={ctrlStyle} onClick={() => seek(30)}>+30s</button>
              </div>
            </div>
          )}
        </div>
      )}

      <style>{`@keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.3 } }`}</style>
    </div>
  );
}

const ctrlStyle = {
  pointerEvents: 'auto',
  background: 'rgba(255,255,255,0.15)',
  border: 'none',
  color: '#fff',
  borderRadius: 12,
  padding: '14px 28px',
  margin: '0 16px',
  fontSize: 26,
  fontWeight: 700,
  cursor: 'pointer',
};
