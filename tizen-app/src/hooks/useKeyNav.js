import { useEffect, useCallback } from 'react';

export const TV_KEYS = {
  UP: 38,
  DOWN: 40,
  LEFT: 37,
  RIGHT: 39,
  ENTER: 13,
  BACK: 10009,
  PLAY: 415,
  PAUSE: 19,
  PLAY_PAUSE: 10252,
  STOP: 413,
  FAST_FWD: 417,
  REWIND: 412,
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406,
};

const ESCAPE = 27;

export function registerTizenKeys() {
  if (typeof window.tizen === 'undefined') return;
  try {
    const wanted = ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
      'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue'];
    window.tizen.tvinputdevice.getSupportedKeys().forEach(key => {
      if (wanted.indexOf(key.name) !== -1) {
        try { window.tizen.tvinputdevice.registerKey(key.name); } catch (e) {}
      }
    });
  } catch (e) {}
}

export function exitApp() {
  try {
    window.tizen.application.getCurrentApplication().exit();
  } catch (e) {}
}

export function useKeyNav(handlers, deps = []) {
  const handleKey = useCallback((e) => {
    const code = e.keyCode === ESCAPE ? TV_KEYS.BACK : e.keyCode;
    const handler = handlers[code];
    if (handler) {
      e.preventDefault();
      e.stopPropagation();
      handler(e);
    }
  }, deps);

  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleKey]);
}
