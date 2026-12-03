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
  STOP: 413,
  FAST_FWD: 417,
  REWIND: 412,
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406,
  NUM_0: 48,
  NUM_1: 49,
  NUM_2: 50,
  NUM_3: 51,
  NUM_4: 52,
  NUM_5: 53,
  NUM_6: 54,
  NUM_7: 55,
  NUM_8: 56,
  NUM_9: 57,
};

export function registerTizenKeys() {
  if (typeof window.tizen === 'undefined') return;
  try {
    const supported = window.tizen.tvinputdevice.getSupportedKeys();
    const toRegister = ['MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
      'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
      '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    supported.forEach(key => {
      if (toRegister.includes(key.name)) {
        try { window.tizen.tvinputdevice.registerKey(key.name); } catch {}
      }
    });
  } catch {}
}

export function useKeyNav(handlers, deps = []) {
  const handleKey = useCallback((e) => {
    const handler = handlers[e.keyCode];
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
