import React, { useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { registerTizenKeys } from '../hooks/useKeyNav';
import { fetchGslbConfig } from '../api/firebase';
import { getServerConfig, setDemo } from '../api/client';
import { loadStreams } from '../api/iptv';

export default function SplashScreen() {
  const { navigate, configureServer, token } = useApp();

  useEffect(() => {
    registerTizenKeys();
    boot();
  }, []);

  async function boot() {
    await new Promise(r => setTimeout(r, 1200));

    // Fetch Firebase GSLB config and iptv-org streams in parallel
    var stored = getServerConfig();
    var tasks = [loadStreams()];
    if (!stored || !stored.ip) tasks.push(fetchGslbConfig());
    var results = await Promise.allSettled(tasks);
    if (!stored || !stored.ip) {
      var gslbResult = results[1];
      if (gslbResult && gslbResult.status === 'fulfilled' && gslbResult.value) {
        configureServer(gslbResult.value);
        setDemo(false);
      }
    }

    if (token) {
      navigate(SCREENS.HOME);
    } else {
      navigate(SCREENS.LOGIN);
    }
  }

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #0a0a0f 0%, #1a0510 100%)',
    }}>
      <div style={{
        fontSize: 96,
        fontWeight: 900,
        color: '#e50914',
        letterSpacing: '-2px',
        textShadow: '0 0 60px rgba(229,9,20,0.6)',
      }}>
        UniqueTV
      </div>
      <div style={{
        fontSize: 32,
        color: '#9999bb',
        marginTop: 24,
        letterSpacing: 4,
        textTransform: 'uppercase',
      }}>
        Live TV & VOD
      </div>
      <div style={{
        marginTop: 80,
        width: 60,
        height: 6,
        background: 'rgba(229,9,20,0.3)',
        borderRadius: 3,
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%',
          background: '#e50914',
          borderRadius: 3,
          animation: 'loadBar 1.2s ease-in-out',
        }}/>
      </div>
      <style>{`
        @keyframes loadBar {
          from { width: 0% }
          to { width: 100% }
        }
      `}</style>
    </div>
  );
}
