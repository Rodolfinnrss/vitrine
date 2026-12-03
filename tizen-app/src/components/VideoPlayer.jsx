import React, { useEffect, useRef } from 'react';

export function hasAvplay() {
  return !!(window.webapis && window.webapis.avplay);
}

export default function VideoPlayer({ url, onEnd, onError, onTimeUpdate, onDuration, style }) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    if (hasAvplay()) playWithAvplay();
    else playWithVideoTag();

    return () => {
      try {
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.removeAttribute('src');
          videoRef.current.load();
          videoRef.current = null;
        } else if (hasAvplay()) {
          window.webapis.avplay.stop();
          window.webapis.avplay.close();
        }
      } catch (e) {}
    };
  }, [url]);

  function playWithAvplay() {
    const avplay = window.webapis.avplay;
    try {
      avplay.open(url);
      avplay.setDisplayRect(0, 0, 1920, 1080);
      avplay.setDisplayMethod('PLAYER_DISPLAY_MODE_FULL_SCREEN');
      avplay.setListener({
        onbufferingstart: () => {},
        onbufferingprogress: () => {},
        onbufferingcomplete: () => {},
        oncurrentplaytime: (time) => onTimeUpdate && onTimeUpdate(time),
        onfinish: () => onEnd && onEnd(),
        onerror: (err) => onError && onError(err),
        onevent: () => {},
        onsubtitlechange: () => {},
        ondrmevent: () => {},
      });
      avplay.prepareAsync(
        () => {
          if (onDuration) onDuration(avplay.getDuration());
          avplay.play();
        },
        (err) => onError && onError(err)
      );
    } catch (e) {
      playWithVideoTag();
    }
  }

  function playWithVideoTag() {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = '';
    const video = document.createElement('video');
    video.src = url;
    video.autoplay = true;
    video.controls = false;
    video.setAttribute('playsinline', '');
    video.style.cssText = 'width:100%;height:100%;object-fit:contain;background:#000;';
    video.onended = () => onEnd && onEnd();
    video.onerror = () => onError && onError('video_error');
    video.ontimeupdate = () => onTimeUpdate && onTimeUpdate(video.currentTime * 1000);
    video.ondurationchange = () => {
      if (onDuration && isFinite(video.duration)) onDuration(video.duration * 1000);
    };
    container.appendChild(video);
    videoRef.current = video;
  }

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', background: '#000', ...style }}>
      {hasAvplay() && (
        <object type="application/avplayer" style={{ position: 'absolute', left: 0, top: 0, width: 1920, height: 1080 }}/>
      )}
    </div>
  );
}

export function pausePlayback(pause) {
  try {
    if (hasAvplay()) {
      if (pause) window.webapis.avplay.pause();
      else window.webapis.avplay.play();
      return;
    }
    const video = document.querySelector('video');
    if (video) {
      if (pause) video.pause();
      else video.play();
    }
  } catch (e) {}
}

export function seekBy(seconds) {
  try {
    if (hasAvplay()) {
      const ms = Math.abs(seconds) * 1000;
      if (seconds > 0) window.webapis.avplay.jumpForward(ms);
      else window.webapis.avplay.jumpBackward(ms);
      return;
    }
    const video = document.querySelector('video');
    if (video) video.currentTime = Math.max(0, video.currentTime + seconds);
  } catch (e) {}
}
