import React, { useState, useEffect, useRef } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { getHome, getColumnContents } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

const ROW_HEIGHT = 462;
const CARD_WIDTH = 220;
const CARD_GAP = 24;

const NAV_ITEMS = [
  { id: 'home', label: 'Início' },
  { id: 'live', label: 'TV ao Vivo' },
  { id: 'vod', label: 'Filmes & Séries' },
  { id: 'search', label: 'Buscar' },
  { id: 'user', label: 'Minha Conta' },
];

export default function HomeScreen() {
  const { navigate, SCREENS: S, goBack, showToast } = useApp();
  const [navIndex, setNavIndex] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rowIndex, setRowIndex] = useState(0);
  const [colIndex, setColIndex] = useState(0);
  const [zone, setZone] = useState('nav'); // 'nav' | 'content'

  useEffect(() => {
    loadHome();
  }, []);

  async function loadHome() {
    setLoading(true);
    try {
      const res = await getHome();
      setData(res?.data);
    } catch {
      showToast('Erro ao carregar conteúdo', 'error');
    } finally {
      setLoading(false);
    }
  }

  useKeyNav({
    [TV_KEYS.LEFT]: () => {
      if (zone === 'content') {
        if (colIndex > 0) setColIndex(c => c - 1);
        else setZone('nav');
      } else {
        setNavIndex(i => Math.max(i - 1, 0));
      }
    },
    [TV_KEYS.RIGHT]: () => {
      if (zone === 'nav') {
        setZone('content');
        setColIndex(0);
      } else {
        const row = data?.rows?.[rowIndex];
        const len = row?.items?.length || 0;
        setColIndex(c => Math.min(c + 1, len - 1));
      }
    },
    [TV_KEYS.UP]: () => {
      if (zone === 'content') moveRow(-1);
      else setNavIndex(i => Math.max(i - 1, 0));
    },
    [TV_KEYS.DOWN]: () => {
      if (zone === 'nav') setNavIndex(i => Math.min(i + 1, NAV_ITEMS.length - 1));
      else moveRow(1);
    },
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => goBack(),
  }, [zone, navIndex, rowIndex, colIndex, data]);

  function moveRow(delta) {
    const rowsList = data?.rows || [];
    const next = Math.max(0, Math.min(rowIndex + delta, rowsList.length - 1));
    const len = rowsList[next]?.items?.length || 1;
    setRowIndex(next);
    setColIndex(c => Math.min(c, len - 1));
  }

  function handleEnter() {
    if (zone === 'nav') {
      const item = NAV_ITEMS[navIndex];
      if (item.id === 'live') navigate(SCREENS.LIVE);
      else if (item.id === 'vod') navigate(SCREENS.VOD_CATEGORY);
      else if (item.id === 'search') navigate(SCREENS.SEARCH);
      else if (item.id === 'user') navigate(SCREENS.USER_CENTER);
    } else {
      const row = data?.rows?.[rowIndex];
      const item = row?.items?.[colIndex];
      if (item) {
        navigate(SCREENS.VOD_DETAIL, { detailData: item });
      }
    }
  }

  const rows = data?.rows || [];

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', background: '#0a0a0f' }}>
      {/* Sidebar Nav */}
      <nav style={{
        width: 240,
        height: '100%',
        background: '#080810',
        display: 'flex',
        flexDirection: 'column',
        padding: '40px 0',
        borderRight: '1px solid #1a1a26',
        flexShrink: 0,
      }}>
        <div style={{ padding: '0 24px 40px', fontSize: 36, fontWeight: 900, color: '#e50914' }}>
          UniqueTV
        </div>
        {NAV_ITEMS.map((item, i) => (
          <div
            key={item.id}
            onClick={() => { setNavIndex(i); setZone('nav'); }}
            style={{
              padding: '20px 28px',
              fontSize: 28,
              color: navIndex === i && zone === 'nav' ? '#fff' : '#9999bb',
              background: navIndex === i && zone === 'nav' ? 'rgba(229,9,20,0.15)' : 'transparent',
              borderLeft: navIndex === i && zone === 'nav' ? '4px solid #e50914' : '4px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s',
              fontWeight: navIndex === i && zone === 'nav' ? 700 : 400,
            }}
          >
            {item.label}
          </div>
        ))}
      </nav>

      {/* Content */}
      <div style={{ flex: 1, overflow: 'hidden', padding: '40px 48px' }}>
        {loading ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <Spinner size={80}/>
          </div>
        ) : (
          <div style={{ overflow: 'hidden', height: '100%' }}>
            {rows.map((row, ri) => (
              <div key={ri} style={{
                height: ROW_HEIGHT,
                transform: `translateY(${-rowIndex * ROW_HEIGHT}px)`,
                transition: 'transform 0.3s ease',
              }}>
                <div style={{
                  fontSize: 28,
                  fontWeight: 700,
                  color: '#fff',
                  marginBottom: 20,
                  paddingLeft: 4,
                }}>
                  {row.name || row.title}
                </div>
                <div style={{
                  display: 'flex',
                  gap: CARD_GAP,
                  transform: `translateX(${ri === rowIndex ? -Math.max(0, colIndex - 4) * (CARD_WIDTH + CARD_GAP) : 0}px)`,
                  transition: 'transform 0.3s ease',
                }}>
                  {(row.items || []).map((item, ci) => (
                    <ContentCard
                      key={ci}
                      item={item}
                      focused={zone === 'content' && rowIndex === ri && colIndex === ci}
                      onClick={() => {
                        setZone('content');
                        setRowIndex(ri);
                        setColIndex(ci);
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ContentCard({ item, focused, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        width: 220,
        flexShrink: 0,
        cursor: 'pointer',
        transition: 'all 0.15s',
        transform: focused ? 'scale(1.08)' : 'scale(1)',
        outline: focused ? '4px solid #e50914' : 'none',
        outlineOffset: 4,
        borderRadius: 10,
        overflow: 'hidden',
        zIndex: focused ? 10 : 1,
        position: 'relative',
      }}
    >
      <div style={{
        width: 220,
        height: 310,
        background: '#1a1a26',
        borderRadius: 10,
        overflow: 'hidden',
        position: 'relative',
      }}>
        {item.coverUrl || item.cover || item.image ? (
          <img
            src={item.coverUrl || item.cover || item.image}
            alt={item.name || item.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            onError={e => { e.target.style.display = 'none'; }}
          />
        ) : (
          <div style={{
            width: '100%', height: '100%',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#555577', fontSize: 22,
          }}>
            Sem imagem
          </div>
        )}
      </div>
      <div style={{
        fontSize: 22,
        color: focused ? '#fff' : '#cccce0',
        padding: '10px 4px 4px',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        fontWeight: focused ? 600 : 400,
      }}>
        {item.name || item.title}
      </div>
    </div>
  );
}
