import { useState, useEffect } from 'react';

export default function FullscreenBtn() {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  function toggle() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }

  return (
    <button
      className="fullscreen-btn"
      onClick={toggle}
      title={isFullscreen ? '전체화면 종료' : '전체화면'}
    >
      {isFullscreen ? '⊡' : '⛶'}
    </button>
  );
}
