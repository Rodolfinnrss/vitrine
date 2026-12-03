import React, { useState, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { getHome } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

const ROW_HEIGHT = 400;
const CARD_W = 190;
const CARD_H = 268;
const CARD_GAP = 20;

const NAV_ITEMS = [
  { id: 'home',   label: 'Início',          icon: '⌂' },
  { id: 'live',   label: 'TV ao Vivo',      icon: '▶' },
  { id: 'vod',    label: 'Filmes & Séries', icon: '🎬' },
  { id: 'search', label: 'Buscar',          icon: '🔍' },
  { id: 'user',   label: 'Minha Conta',     icon: '◉' },
];

export default function HomeScreen() {
  const { navigate, goBack, showToast } = useApp();
  const [navIndex, setNavIndex]   = useState(0);
  const [data, setData]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [rowIndex, setRowIndex]   = useState(0);
  const [colIndex, setColIndex]   = useState(0);
  const [zone, setZone]           = useState('nav');

  useEffect(() => {
    getHome()
      .then(res => setData(res && res.data ? res.data : null))
      .catch(() => showToast('Erro ao carregar conteúdo', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const rows = (data && data.rows) ? data.rows : [];

  const heroItem = zone === 'content'
    ? (rows[rowIndex] && rows[rowIndex].items ? rows[rowIndex].items[colIndex] : null)
    : (rows[0] && rows[0].items ? rows[0].items[0] : null);

  function moveRow(delta) {
    var next = Math.max(0, Math.min(rowIndex + delta, rows.length - 1));
    var len = rows[next] && rows[next].items ? rows[next].items.length : 1;
    setRowIndex(next);
    setColIndex(function(c) { return Math.min(c, len - 1); });
  }

  function handleEnter() {
    if (zone === 'nav') {
      var item = NAV_ITEMS[navIndex];
      if (item.id === 'live')   navigate(SCREENS.LIVE);
      else if (item.id === 'vod')    navigate(SCREENS.VOD_CATEGORY);
      else if (item.id === 'search') navigate(SCREENS.SEARCH);
      else if (item.id === 'user')   navigate(SCREENS.USER_CENTER);
      else { setZone('content'); }
    } else {
      var row = rows[rowIndex];
      var ci  = row && row.items ? row.items[colIndex] : null;
      if (ci) navigate(SCREENS.VOD_DETAIL, { detailData: ci });
    }
  }

  useKeyNav({
    [TV_KEYS.LEFT]: function() {
      if (zone === 'content') {
        if (colIndex > 0) setColIndex(function(c) { return c - 1; });
        else setZone('nav');
      } else {
        setNavIndex(function(i) { return Math.max(i - 1, 0); });
      }
    },
    [TV_KEYS.RIGHT]: function() {
      if (zone === 'nav') { setZone('content'); setColIndex(0); }
      else {
        var row = rows[rowIndex];
        var len = row && row.items ? row.items.length : 0;
        setColIndex(function(c) { return Math.min(c + 1, len - 1); });
      }
    },
    [TV_KEYS.UP]: function() {
      if (zone === 'content') moveRow(-1);
      else setNavIndex(function(i) { return Math.max(i - 1, 0); });
    },
    [TV_KEYS.DOWN]: function() {
      if (zone === 'nav') setNavIndex(function(i) { return Math.min(i + 1, NAV_ITEMS.length - 1); });
      else moveRow(1);
    },
    [TV_KEYS.ENTER]: handleEnter,
    [TV_KEYS.BACK]:  function() { goBack(); },
  }, [zone, navIndex, rowIndex, colIndex, rows]);

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#080810' }}>

      {/* Sidebar */}
      <nav style={{
        width: 240, height: '100%', background: '#060608',
        display: 'flex', flexDirection: 'column',
        borderRight: '1px solid #1a1a2a', flexShrink: 0,
        paddingTop: 36,
      }}>
        <div style={{ padding: '0 24px 36px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#e50914', letterSpacing: '-1px' }}>UniqueTV</div>
        </div>
        {NAV_ITEMS.map(function(item, i) {
          var active = navIndex === i && zone === 'nav';
          return (
            <div
              key={item.id}
              onClick={function() { setNavIndex(i); setZone('nav'); }}
              style={{
                padding: '18px 24px',
                fontSize: 24,
                display: 'flex', alignItems: 'center', gap: 16,
                color: active ? '#fff' : '#8888aa',
                background: active ? 'rgba(229,9,20,0.14)' : 'transparent',
                borderLeft: '4px solid ' + (active ? '#e50914' : 'transparent'),
                cursor: 'pointer',
                fontWeight: active ? 700 : 400,
                transition: 'all 0.15s',
              }}
            >
              <span style={{ fontSize: 20, width: 24, textAlign: 'center' }}>{item.icon}</span>
              {item.label}
            </div>
          );
        })}
      </nav>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', padding: '36px 44px' }}>

        {/* Hero banner */}
        <div style={{ height: 220, flexShrink: 0, marginBottom: 20, borderRadius: 14, overflow: 'hidden', position: 'relative', background: '#12121a' }}>
          {heroItem ? (
            <>
              <div style={{
                position: 'absolute', inset: 0,
                backgroundImage: 'url(' + (heroItem.coverUrl || '') + ')',
                backgroundSize: 'cover', backgroundPosition: 'center 30%',
                filter: 'blur(18px) brightness(0.28)', transform: 'scale(1.08)',
              }}/>
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(to right, rgba(6,6,8,0.9) 0%, rgba(6,6,8,0.5) 50%, rgba(6,6,8,0.1) 100%)',
              }}/>
              <div style={{ position: 'relative', display: 'flex', height: '100%', padding: '20px 24px', gap: 20, alignItems: 'center' }}>
                <img
                  src={heroItem.coverUrl}
                  alt={heroItem.name}
                  style={{ height: 180, width: 126, objectFit: 'cover', borderRadius: 10, flexShrink: 0, boxShadow: '0 8px 24px rgba(0,0,0,0.6)' }}
                  onError={function(e) { e.target.style.display = 'none'; }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 42, fontWeight: 900, lineHeight: 1.1, marginBottom: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {heroItem.name}
                  </div>
                  <div style={{ display: 'flex', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
                    {heroItem.year  && <HeroTag>{heroItem.year}</HeroTag>}
                    {heroItem.genre && <HeroTag>{heroItem.genre}</HeroTag>}
                    {heroItem.score && <HeroTag style={{ color: '#ffd700' }}>⭐ {heroItem.score}</HeroTag>}
                    {heroItem.duration && <HeroTag>{heroItem.duration}</HeroTag>}
                  </div>
                  <div style={{ fontSize: 20, color: '#aaaacc', lineHeight: 1.6, maxHeight: 56, overflow: 'hidden' }}>
                    {heroItem.description}
                  </div>
                </div>
                <div style={{
                  flexShrink: 0, padding: '0 32px', height: 56, lineHeight: '56px',
                  background: zone === 'content' ? '#e50914' : 'rgba(229,9,20,0.3)',
                  borderRadius: 10, fontSize: 24, fontWeight: 700, color: '#fff',
                  border: '2px solid ' + (zone === 'content' ? '#e50914' : 'rgba(229,9,20,0.4)'),
                  transition: 'all 0.2s', marginRight: 8,
                }}>
                  ▶ Assistir
                </div>
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#333' }}>
              {loading ? <Spinner/> : null}
            </div>
          )}
        </div>

        {/* Rows */}
        {loading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Spinner size={72}/>
          </div>
        ) : (
          <div style={{ flex: 1, overflow: 'hidden' }}>
            {rows.map(function(row, ri) {
              return (
                <div key={ri} style={{
                  height: ROW_HEIGHT,
                  transform: 'translateY(' + (-rowIndex * ROW_HEIGHT) + 'px)',
                  transition: 'transform 0.3s ease',
                }}>
                  <div style={{ fontSize: 24, fontWeight: 700, color: ri === rowIndex ? '#fff' : '#8888aa', marginBottom: 14, paddingLeft: 2, letterSpacing: 0.5 }}>
                    {row.name || row.title}
                  </div>
                  <div style={{
                    display: 'flex',
                    gap: CARD_GAP,
                    transform: 'translateX(' + (ri === rowIndex ? -Math.max(0, colIndex - 5) * (CARD_W + CARD_GAP) : 0) + 'px)',
                    transition: 'transform 0.3s ease',
                  }}>
                    {(row.items || []).map(function(item, ci) {
                      return (
                        <ContentCard
                          key={ci}
                          item={item}
                          focused={zone === 'content' && rowIndex === ri && colIndex === ci}
                          onClick={function() { setZone('content'); setRowIndex(ri); setColIndex(ci); }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function HeroTag({ children, style }) {
  return (
    <span style={Object.assign({
      background: 'rgba(255,255,255,0.1)', borderRadius: 6,
      padding: '4px 14px', fontSize: 18, color: '#cccce0',
    }, style || {})}>
      {children}
    </span>
  );
}

function ContentCard({ item, focused, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        width: CARD_W, flexShrink: 0, cursor: 'pointer', position: 'relative',
        transform: focused ? 'scale(1.08)' : 'scale(1)',
        zIndex: focused ? 10 : 1,
        transition: 'transform 0.15s',
      }}
    >
      <div style={{
        width: CARD_W, height: CARD_H, borderRadius: 10, overflow: 'hidden',
        border: '3px solid ' + (focused ? '#e50914' : 'transparent'),
        transition: 'border-color 0.15s',
        boxShadow: focused ? '0 0 0 2px rgba(229,9,20,0.4)' : 'none',
        position: 'relative',
      }}>
        {(item.coverUrl || item.cover) ? (
          <img
            src={item.coverUrl || item.cover}
            alt={item.name || item.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            onError={function(e) { e.target.style.display = 'none'; }}
          />
        ) : (
          <div style={{ width: '100%', height: '100%', background: '#1a1a2a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#444466', fontSize: 18 }}>
            Sem imagem
          </div>
        )}
        {item.score && (
          <div style={{
            position: 'absolute', top: 8, right: 8,
            background: 'rgba(0,0,0,0.75)', borderRadius: 6,
            padding: '3px 8px', fontSize: 16, color: '#ffd700', fontWeight: 700,
          }}>
            ⭐{item.score}
          </div>
        )}
      </div>
      <div style={{
        fontSize: 18, color: focused ? '#fff' : '#aaaacc',
        padding: '8px 2px 2px', overflow: 'hidden', textOverflow: 'ellipsis',
        whiteSpace: 'nowrap', fontWeight: focused ? 600 : 400,
        transition: 'color 0.15s',
      }}>
        {item.name || item.title}
      </div>
      {item.year && (
        <div style={{ fontSize: 15, color: '#666688', padding: '0 2px' }}>{item.year} · {item.genre}</div>
      )}
    </div>
  );
}
