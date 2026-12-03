import React, { useState, useRef, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { searchByName } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

const KEYBOARD = [
  ['1','2','3','4','5','6','7','8','9','0'],
  ['Q','W','E','R','T','Y','U','I','O','P'],
  ['A','S','D','F','G','H','J','K','L','⌫'],
  ['Z','X','C','V','B','N','M',' ','⏎','?'],
];

export default function SearchScreen() {
  const { navigate, goBack } = useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [kbRow, setKbRow] = useState(0);
  const [kbCol, setKbCol] = useState(0);
  const [zone, setZone] = useState('keyboard');
  const [resultIndex, setResultIndex] = useState(0);
  const searchTimer = useRef(null);

  useEffect(() => {
    if (query.length >= 2) {
      clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => doSearch(query), 800);
    } else {
      setResults([]);
    }
    return () => clearTimeout(searchTimer.current);
  }, [query]);

  async function doSearch(q) {
    setLoading(true);
    try {
      const res = await searchByName({ keyword: q, page: 1, pageSize: 20 });
      setResults(res?.data?.list || res?.data || []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  useKeyNav({
    [TV_KEYS.UP]: () => {
      if (zone === 'keyboard') setKbRow(r => Math.max(r - 1, 0));
      else if (zone === 'results') {
        if (resultIndex === 0) setZone('keyboard');
        else setResultIndex(i => i - 1);
      }
    },
    [TV_KEYS.DOWN]: () => {
      if (zone === 'keyboard') {
        if (kbRow < KEYBOARD.length - 1) setKbRow(r => r + 1);
        else if (results.length) setZone('results');
      } else {
        setResultIndex(i => Math.min(i + 1, results.length - 1));
      }
    },
    [TV_KEYS.LEFT]: () => {
      if (zone === 'keyboard') setKbCol(c => Math.max(c - 1, 0));
      else setZone('keyboard');
    },
    [TV_KEYS.RIGHT]: () => {
      if (zone === 'keyboard') {
        const rowLen = KEYBOARD[kbRow].length;
        setKbCol(c => Math.min(c + 1, rowLen - 1));
      }
    },
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => {
      if (zone === 'results') setZone('keyboard');
      else goBack();
    },
  }, [zone, kbRow, kbCol, resultIndex, results, query]);

  function handleEnter() {
    if (zone === 'results') {
      const item = results[resultIndex];
      if (item) navigate(SCREENS.VOD_DETAIL, { detailData: item });
      return;
    }
    const key = KEYBOARD[kbRow][kbCol];
    if (key === '⌫') setQuery(q => q.slice(0, -1));
    else if (key === '⏎') {
      if (results.length) setZone('results');
    } else {
      setQuery(q => q + key);
    }
  }

  return (
    <div style={{ display: 'flex', height: '100%', background: '#0a0a0f', padding: '60px 80px', gap: 60 }}>
      {/* Left: search + keyboard */}
      <div style={{ width: 760, flexShrink: 0 }}>
        {/* Search input display */}
        <div style={{
          background: '#12121a',
          borderRadius: 16,
          padding: '24px 32px',
          marginBottom: 48,
          border: '2px solid #252538',
          display: 'flex',
          alignItems: 'center',
          gap: 20,
          minHeight: 80,
        }}>
          <span style={{ color: '#9999bb', fontSize: 32 }}>🔍</span>
          <span style={{ fontSize: 32, color: query ? '#fff' : '#555577', flex: 1 }}>
            {query || 'Buscar conteúdo...'}
          </span>
          {loading && <Spinner size={36}/>}
        </div>

        {/* On-screen keyboard */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {KEYBOARD.map((row, ri) => (
            <div key={ri} style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              {row.map((key, ci) => {
                const isFocused = zone === 'keyboard' && kbRow === ri && kbCol === ci;
                return (
                  <button
                    key={ci}
                    onClick={() => { setKbRow(ri); setKbCol(ci); setZone('keyboard'); }}
                    style={{
                      width: key === ' ' || key === '⌫' || key === '⏎' ? 120 : 64,
                      height: 64,
                      borderRadius: 10,
                      border: isFocused ? '2px solid #e50914' : '2px solid #252538',
                      background: isFocused ? '#e50914' : '#12121a',
                      color: '#fff',
                      fontSize: 26,
                      fontWeight: 700,
                      cursor: 'pointer',
                      transform: isFocused ? 'scale(1.1)' : 'scale(1)',
                      transition: 'all 0.1s',
                    }}
                  >
                    {key === ' ' ? 'ESPAÇO' : key}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Right: results */}
      <div style={{ flex: 1, overflowY: 'hidden' }}>
        <div style={{ fontSize: 32, fontWeight: 700, marginBottom: 32, color: '#9999bb' }}>
          {results.length > 0 ? `${results.length} resultado(s)` : 'Resultados'}
        </div>
        {results.length === 0 && !loading && query.length >= 2 && (
          <div style={{ fontSize: 28, color: '#555577', textAlign: 'center', paddingTop: 60 }}>
            Nenhum resultado encontrado
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {results.map((item, i) => {
            const focused = zone === 'results' && resultIndex === i;
            return (
              <div
                key={i}
                onClick={() => { setResultIndex(i); setZone('results'); }}
                style={{
                  display: 'flex',
                  gap: 24,
                  padding: 20,
                  borderRadius: 16,
                  background: focused ? '#252538' : '#12121a',
                  border: `2px solid ${focused ? '#e50914' : '#1a1a26'}`,
                  cursor: 'pointer',
                  transform: focused ? 'scale(1.02)' : 'scale(1)',
                  transition: 'all 0.15s',
                }}
              >
                {(item.coverUrl || item.cover) && (
                  <img
                    src={item.coverUrl || item.cover}
                    alt={item.name}
                    style={{ width: 80, height: 110, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                    onError={e => { e.target.style.display = 'none'; }}
                  />
                )}
                <div>
                  <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>{item.name || item.title}</div>
                  <div style={{ fontSize: 22, color: '#9999bb' }}>{item.year} {item.genre}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
