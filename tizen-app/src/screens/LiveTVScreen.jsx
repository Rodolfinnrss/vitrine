import React, { useState, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { getLiveData, startPlayLive, getProgram } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

export default function LiveTVScreen() {
  const { navigate, goBack, showToast } = useApp();
  const [channels, setChannels] = useState([]);
  const [groups, setGroups] = useState([]);
  const [groupIndex, setGroupIndex] = useState(0);
  const [channelIndex, setChannelIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [zone, setZone] = useState('groups');

  useEffect(() => {
    loadChannels();
  }, []);

  async function loadChannels() {
    setLoading(true);
    try {
      const res = await getLiveData({});
      const data = res?.data || [];
      setGroups(data);
      if (data[0]?.channels) setChannels(data[0].channels);
    } catch {
      showToast('Erro ao carregar canais', 'error');
    } finally {
      setLoading(false);
    }
  }

  useKeyNav({
    [TV_KEYS.UP]: () => {
      if (zone === 'groups') setGroupIndex(i => Math.max(i - 1, 0));
      else setChannelIndex(i => Math.max(i - 1, 0));
    },
    [TV_KEYS.DOWN]: () => {
      if (zone === 'groups') {
        const newIdx = Math.min(groupIndex + 1, groups.length - 1);
        setGroupIndex(newIdx);
        setChannels(groups[newIdx]?.channels || []);
        setChannelIndex(0);
      } else {
        setChannelIndex(i => Math.min(i + 1, channels.length - 1));
      }
    },
    [TV_KEYS.RIGHT]: () => {
      if (zone === 'groups' && channels.length) {
        setZone('channels');
      }
    },
    [TV_KEYS.LEFT]: () => {
      if (zone === 'channels') setZone('groups');
    },
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => goBack(),
  }, [zone, groupIndex, channelIndex, channels, groups]);

  async function handleEnter() {
    if (zone === 'groups') {
      setZone('channels');
      return;
    }
    const ch = channels[channelIndex];
    if (!ch) return;
    setLoading(true);
    try {
      const res = await startPlayLive({ channelId: ch.id });
      if (res?.data?.url) {
        navigate(SCREENS.PLAYER, { playerData: { url: res.data.url, title: ch.name, type: 'live' } });
      } else {
        showToast('Erro ao iniciar reprodução', 'error');
      }
    } catch {
      showToast('Falha ao obter stream', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: 'flex', height: '100%', background: '#0a0a0f' }}>
      {/* Groups */}
      <div style={{
        width: 320,
        height: '100%',
        background: '#080810',
        borderRight: '1px solid #1a1a26',
        overflowY: 'hidden',
        padding: '40px 0',
      }}>
        <div style={{ fontSize: 32, fontWeight: 700, padding: '0 28px 32px', color: '#e50914' }}>
          Grupos
        </div>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 60 }}>
            <Spinner/>
          </div>
        ) : (
          groups.map((g, i) => (
            <div
              key={i}
              onClick={() => { setGroupIndex(i); setChannels(g.channels || []); setChannelIndex(0); setZone('groups'); }}
              style={{
                padding: '18px 28px',
                fontSize: 26,
                color: groupIndex === i ? '#fff' : '#9999bb',
                background: groupIndex === i && zone === 'groups' ? 'rgba(229,9,20,0.15)' : 'transparent',
                borderLeft: groupIndex === i && zone === 'groups' ? '4px solid #e50914' : '4px solid transparent',
                cursor: 'pointer',
              }}
            >
              {g.name || g.title}
            </div>
          ))
        )}
      </div>

      {/* Channels */}
      <div style={{ flex: 1, padding: '40px 48px', overflowY: 'hidden' }}>
        <div style={{ fontSize: 36, fontWeight: 700, marginBottom: 32 }}>
          {groups[groupIndex]?.name || 'Canais'}
        </div>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 24,
        }}>
          {channels.map((ch, i) => (
            <ChannelCard
              key={i}
              channel={ch}
              focused={zone === 'channels' && channelIndex === i}
              onClick={() => { setChannelIndex(i); setZone('channels'); }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ChannelCard({ channel, focused, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        background: focused ? '#252538' : '#12121a',
        borderRadius: 12,
        padding: 24,
        cursor: 'pointer',
        border: `2px solid ${focused ? '#e50914' : '#1a1a26'}`,
        transform: focused ? 'scale(1.05)' : 'scale(1)',
        transition: 'all 0.15s',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 16,
      }}
    >
      {channel.logo ? (
        <img
          src={channel.logo}
          alt={channel.name}
          style={{ width: 80, height: 80, objectFit: 'contain' }}
          onError={e => { e.target.style.display = 'none'; }}
        />
      ) : (
        <div style={{
          width: 80, height: 80,
          background: '#1a1a26',
          borderRadius: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#555577', fontSize: 20,
        }}>
          TV
        </div>
      )}
      <div style={{
        fontSize: 24,
        color: focused ? '#fff' : '#cccce0',
        fontWeight: focused ? 700 : 400,
        textAlign: 'center',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        width: '100%',
      }}>
        {channel.name}
      </div>
    </div>
  );
}
