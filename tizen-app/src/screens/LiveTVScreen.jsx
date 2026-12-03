import React, { useState, useEffect, useRef } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { getLiveData, startPlayLive } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

var CH_H = 96;
var VISIBLE_CH = 9;

function fmtTime(ts) {
  var d = new Date(ts);
  var h = d.getHours();
  var m = d.getMinutes();
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function progPct(prg) {
  if (!prg) return 0;
  var dur = prg.end - prg.start;
  if (dur <= 0) return 0;
  return Math.max(0, Math.min(100, ((Date.now() - prg.start) / dur) * 100));
}

export default function LiveTVScreen() {
  var app = useApp();
  var navigate  = app.navigate;
  var goBack    = app.goBack;
  var showToast = app.showToast;

  var [groups,       setGroups]       = useState([]);
  var [groupIndex,   setGroupIndex]   = useState(0);
  var [chIndex,      setChIndex]      = useState(0);
  var [zone,         setZone]         = useState('groups');
  var [loading,      setLoading]      = useState(true);
  var [playLoading,  setPlayLoading]  = useState(false);

  useEffect(function() {
    getLiveData({})
      .then(function(res) {
        var data = res && res.data ? res.data : [];
        setGroups(Array.isArray(data) ? data : []);
      })
      .catch(function() { showToast('Erro ao carregar canais', 'error'); })
      .finally(function() { setLoading(false); });
  }, []);

  var channels = (groups[groupIndex] && groups[groupIndex].channels) ? groups[groupIndex].channels : [];
  var focusedCh = channels[chIndex] || null;
  var focusedProg = focusedCh && focusedCh.programs ? focusedCh.programs[0] : null;
  var nextProg    = focusedCh && focusedCh.programs ? focusedCh.programs[1] : null;

  function changeGroup(delta) {
    var next = Math.max(0, Math.min(groupIndex + delta, groups.length - 1));
    setGroupIndex(next);
    setChIndex(0);
  }

  async function playChannel(ch) {
    if (!ch) return;
    setPlayLoading(true);
    try {
      var res = await startPlayLive({ channelId: ch.id });
      if (res && res.data && res.data.url) {
        navigate(SCREENS.PLAYER, { playerData: { url: res.data.url, title: ch.name, type: 'live' } });
      } else {
        showToast('Erro ao iniciar reprodução', 'error');
      }
    } catch (e) {
      showToast('Falha ao obter stream', 'error');
    } finally {
      setPlayLoading(false);
    }
  }

  useKeyNav({
    [TV_KEYS.UP]: function() {
      if (zone === 'groups') changeGroup(-1);
      else setChIndex(function(i) { return Math.max(i - 1, 0); });
    },
    [TV_KEYS.DOWN]: function() {
      if (zone === 'groups') changeGroup(1);
      else setChIndex(function(i) { return Math.min(i + 1, channels.length - 1); });
    },
    [TV_KEYS.RIGHT]: function() { if (zone === 'groups' && channels.length) setZone('channels'); },
    [TV_KEYS.LEFT]:  function() { if (zone === 'channels') setZone('groups'); },
    [TV_KEYS.ENTER]: function() {
      if (zone === 'groups') { setZone('channels'); return; }
      playChannel(channels[chIndex]);
    },
    [TV_KEYS.BACK]: function() { goBack(); },
  }, [zone, groupIndex, chIndex, channels, groups]);

  var scrollTop = Math.max(0, chIndex - 4) * CH_H;

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#080810' }}>

      {/* Groups sidebar */}
      <div style={{ width: 260, flexShrink: 0, background: '#060608', borderRight: '1px solid #1a1a2a', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '32px 24px 20px', fontSize: 22, fontWeight: 700, color: '#e50914', letterSpacing: 0.5 }}>
          TV AO VIVO
        </div>
        {loading ? (
          <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner/></div>
        ) : (
          <div style={{ flex: 1, overflow: 'hidden' }}>
            {groups.map(function(g, i) {
              var active = groupIndex === i && zone === 'groups';
              return (
                <div
                  key={i}
                  onClick={function() { setGroupIndex(i); setChIndex(0); setZone('groups'); }}
                  style={{
                    padding: '16px 24px',
                    fontSize: 22,
                    color: active ? '#fff' : (groupIndex === i ? '#ddddff' : '#7777aa'),
                    background: active ? 'rgba(229,9,20,0.14)' : (groupIndex === i ? 'rgba(255,255,255,0.04)' : 'transparent'),
                    borderLeft: '4px solid ' + (active ? '#e50914' : (groupIndex === i ? 'rgba(229,9,20,0.3)' : 'transparent')),
                    cursor: 'pointer',
                    fontWeight: groupIndex === i ? 700 : 400,
                    transition: 'all 0.15s',
                  }}
                >
                  {g.name}
                  <span style={{ fontSize: 16, color: '#555577', marginLeft: 8 }}>
                    {g.channels ? g.channels.length : 0}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Channel list */}
      <div style={{ width: 740, flexShrink: 0, borderRight: '1px solid #1a1a2a', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={{ padding: '20px 28px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #1a1a2a', flexShrink: 0 }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>
            {groups[groupIndex] ? groups[groupIndex].name : 'Canais'}
          </div>
          <div style={{ fontSize: 18, color: '#666688' }}>{channels.length} canais</div>
        </div>

        {/* Channel rows */}
        <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
          <div style={{
            transform: 'translateY(-' + scrollTop + 'px)',
            transition: 'transform 0.25s ease',
          }}>
            {channels.map(function(ch, i) {
              var focused = zone === 'channels' && chIndex === i;
              var prg = ch.programs ? ch.programs[0] : null;
              var pct = progPct(prg);
              return (
                <div
                  key={ch.id}
                  onClick={function() { setChIndex(i); setZone('channels'); }}
                  style={{
                    height: CH_H,
                    display: 'flex', alignItems: 'center',
                    padding: '0 16px 0 8px',
                    gap: 16,
                    background: focused ? 'rgba(229,9,20,0.12)' : (i % 2 === 0 ? 'rgba(255,255,255,0.015)' : 'transparent'),
                    borderLeft: '4px solid ' + (focused ? '#e50914' : 'transparent'),
                    cursor: 'pointer',
                    transition: 'all 0.15s',
                    position: 'relative',
                  }}
                >
                  {/* Channel number */}
                  <div style={{ width: 48, flexShrink: 0, textAlign: 'center', fontSize: 18, fontWeight: 700, color: focused ? '#e50914' : '#555577' }}>
                    {ch.chNum}
                  </div>

                  {/* Logo */}
                  <div style={{ width: 60, height: 60, flexShrink: 0, borderRadius: 10, overflow: 'hidden' }}>
                    {ch.logo ? (
                      <img src={ch.logo} alt={ch.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={function(e) { e.target.style.display='none'; }}/>
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: '#1a1a2a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#444466', fontSize: 14 }}>TV</div>
                    )}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 20, fontWeight: focused ? 700 : 500, color: focused ? '#fff' : '#ccccee', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>
                      {ch.name}
                    </div>
                    {prg && (
                      <>
                        <div style={{ fontSize: 16, color: focused ? '#ddddff' : '#7777aa', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 5 }}>
                          {prg.title}
                          <span style={{ marginLeft: 8, opacity: 0.6 }}>{fmtTime(prg.start)} – {fmtTime(prg.end)}</span>
                        </div>
                        <div style={{ height: 3, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: pct + '%', background: focused ? '#e50914' : '#555577', transition: 'width 1s linear', borderRadius: 2 }}/>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Play icon on focus */}
                  {focused && (
                    <div style={{ flexShrink: 0, fontSize: 22, color: '#e50914', marginLeft: 4 }}>
                      {playLoading ? '⏳' : '▶'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Channel detail panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '36px 40px', background: '#08080e' }}>
        {focusedCh ? (
          <>
            {/* Logo + name */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 28, marginBottom: 36 }}>
              <div style={{ width: 100, height: 100, borderRadius: 18, overflow: 'hidden', flexShrink: 0, boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                {focusedCh.logo ? (
                  <img src={focusedCh.logo} alt={focusedCh.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
                ) : null}
              </div>
              <div>
                <div style={{ fontSize: 15, color: '#e50914', fontWeight: 700, letterSpacing: 2, marginBottom: 6 }}>
                  CANAL {focusedCh.chNum}
                </div>
                <div style={{ fontSize: 36, fontWeight: 900, color: '#fff' }}>{focusedCh.name}</div>
              </div>
            </div>

            {/* Current program */}
            {focusedProg && (
              <div style={{ background: '#12121e', borderRadius: 14, padding: '24px 28px', marginBottom: 20, border: '1px solid #1e1e2e' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <div style={{ background: '#e50914', borderRadius: 6, padding: '4px 12px', fontSize: 14, fontWeight: 700, letterSpacing: 1 }}>AO VIVO</div>
                  <div style={{ fontSize: 15, color: '#7777aa' }}>{fmtTime(focusedProg.start)} – {fmtTime(focusedProg.end)}</div>
                </div>
                <div style={{ fontSize: 26, fontWeight: 700, color: '#fff', marginBottom: 14 }}>{focusedProg.title}</div>
                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 6, height: 6, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: progPct(focusedProg) + '%', background: '#e50914', borderRadius: 6, transition: 'width 1s linear' }}/>
                </div>
                <div style={{ marginTop: 8, fontSize: 14, color: '#555577', textAlign: 'right' }}>
                  {Math.round(progPct(focusedProg))}% concluído
                </div>
              </div>
            )}

            {/* Next program */}
            {nextProg && (
              <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 14, padding: '20px 28px', marginBottom: 28, border: '1px solid #161622' }}>
                <div style={{ fontSize: 13, color: '#666688', fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>A SEGUIR</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
                  <div style={{ fontSize: 22, fontWeight: 600, color: '#ccccee', flex: 1 }}>{nextProg.title}</div>
                  <div style={{ fontSize: 15, color: '#7777aa', flexShrink: 0 }}>{fmtTime(nextProg.start)}</div>
                </div>
              </div>
            )}

            {/* Play button */}
            <div
              onClick={function() { playChannel(focusedCh); }}
              style={{
                height: 68, lineHeight: '68px', textAlign: 'center',
                background: zone === 'channels' ? '#e50914' : 'rgba(229,9,20,0.2)',
                border: '2px solid ' + (zone === 'channels' ? '#e50914' : 'rgba(229,9,20,0.4)'),
                borderRadius: 12, fontSize: 26, fontWeight: 700, color: '#fff',
                cursor: 'pointer', transition: 'all 0.2s', letterSpacing: 0.5,
              }}
            >
              {playLoading ? 'Carregando...' : '▶  Assistir ' + focusedCh.name}
            </div>

            <div style={{ marginTop: 20, textAlign: 'center', fontSize: 16, color: '#444466' }}>
              Pressione OK para reproduzir
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#333355', fontSize: 22 }}>
            Selecione um canal
          </div>
        )}
      </div>
    </div>
  );
}
