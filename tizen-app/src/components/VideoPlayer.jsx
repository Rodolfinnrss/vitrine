import React, { useEffect, useRef, useCallback } from 'react';

export default function VideoPlayer({ url, onEnd, onError, onTimeUpdate, style }) {
  const playerRef = useRef(null);
  const containerRef = useRef(null);
  const isPlaying = useRef(false);

  const initPlayer = useCallback(() => {
    if (typeof window.webapis === 'undefined' || !window.webapis.avplay) {
      fallbackToVideoTag(url);
      return;
    }

    try {
      const avplay = window.webapis.avplay;
      avplay.open(url);

      const rect = containerRef.current?.getBoundingClientRect() || { left: 0, top: 0, width: 1920, height: 1080 };
      avplay.setDisplayRect(
        Math.round(rect.left),
        Math.round(rect.top),
        Math.round(rect.width),
        Math.round(rect.height)
      );
      avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN');

      avplay.setListener({
        onbufferingstart: () => {},
        onbufferingprogress: () => {},
        onbufferingcomplete: () => {},
        oncurrentplaytime: (time) => {
          if (onTimeUpdate) onTimeUpdate(time);
        },
        onfinish: () => {
          isPlaying.current = false;
          if (onEnd) onEnd();
        },
        onerror: (err) => {
          if (onError) onError(err);
        },
        onevent: () => {},
        onsubtitlechange: () => {},
        ondrmevent: () => {},
      });

      avplay.prepareAsync(
        () => {
          avplay.play();
          isPlaying.current = true;
        },
        (err) => {
          if (onError) onError(err);
        }
      );

      playerRef.current = avplay;
    } catch (e) {
      fallbackToVideoTag(url);
    }
  }, [url]);

  function fallbackToVideoTag(src) {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = '';
    const video = document.createElement('video');
    video.src = src;
    video.autoplay = true;
    video.controls = false;
    video.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000;';
    video.onended = () => { if (onEnd) onEnd(); };
    video.onerror = () => { if (onError) onError('video_error'); };
    video.ontimeupdate = () => { if (onTimeUpdate) onTimeUpdate(video.currentTime * 1000); };
    containerRef.current.appendChild(video);
    playerRef.current = video;
  }

  useEffect(() => {
    initPlayer();
    return () => {
      try {
        if (playerRef.current && typeof playerRef.current.stop === 'function') {
          playerRef.current.stop();
          playerRef.current.close();
        } else if (playerRef.current instanceof HTMLVideoElement) {
          playerRef.current.src = '';
        }
      } catch {}
    };
  }, [url]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        background: '#000',
        position: 'relative',
        ...style,
      }}
    />
  );
}
