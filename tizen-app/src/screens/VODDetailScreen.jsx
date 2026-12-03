import React, { useState, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { getItemData, startPlayVOD, addFavorite, delFavorite } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

const ACTIONS = ['play', 'favorite', 'back'];

export default function VODDetailScreen() {
  const { detailData, navigate, goBack, showToast } = useApp();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionIndex, setActionIndex] = useState(0);
  const [isFav, setIsFav] = useState(false);
  const [playLoading, setPlayLoading] = useState(false);

  useEffect(() => {
    if (detailData?.id) loadDetail(detailData.id);
    else { setDetail(detailData); setLoading(false); }
  }, []);

  async function loadDetail(id) {
    setLoading(true);
    try {
      const res = await getItemData({ itemId: id });
      setDetail(res?.data || detailData);
    } catch {
      setDetail(detailData);
    } finally {
      setLoading(false);
    }
  }

  useKeyNav({
    [TV_KEYS.LEFT]: () => setActionIndex(i => Math.max(i - 1, 0)),
    [TV_KEYS.RIGHT]: () => setActionIndex(i => Math.min(i + 1, ACTIONS.length - 1)),
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => goBack(),
  }, [actionIndex, detail, isFav]);

  async function handleEnter() {
    if (ACTIONS[actionIndex] === 'play') await handlePlay();
    else if (ACTIONS[actionIndex] === 'favorite') await handleFavorite();
    else goBack();
  }

  async function handlePlay() {
    if (!detail?.id) return;
    setPlayLoading(true);
    try {
      const res = await startPlayVOD({ itemId: detail.id });
      if (res?.data?.url) {
        navigate(SCREENS.PLAYER, { playerData: { url: res.data.url, title: detail.name || detail.title } });
      } else {
        showToast('Erro ao obter link de reprodução', 'error');
      }
    } catch {
      showToast('Falha ao iniciar reprodução', 'error');
    } finally {
      setPlayLoading(false);
    }
  }

  async function handleFavorite() {
    try {
      if (isFav) {
        await delFavorite({ itemId: detail.id });
        setIsFav(false);
        showToast('Removido dos favoritos', 'info');
      } else {
        await addFavorite({ itemId: detail.id });
        setIsFav(true);
        showToast('Adicionado aos favoritos!', 'success');
      }
    } catch {
      showToast('Erro ao atualizar favoritos', 'error');
    }
  }

  if (loading) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0f' }}>
        <Spinner size={80}/>
      </div>
    );
  }

  const item = detail || {};
  const cover = item.coverUrl || item.cover || item.image;
  const bg = item.backdropUrl || item.backdrop || cover;

  return (
    <div style={{ width: '100%', height: '100%', background: '#0a0a0f', position: 'relative', overflow: 'hidden' }}>
      {/* Background */}
      {bg && (
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: `url(${bg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          filter: 'blur(8px) brightness(0.25)',
          transform: 'scale(1.05)',
        }}/>
      )}

      {/* Content */}
      <div style={{
        position: 'relative',
        display: 'flex',
        height: '100%',
        padding: '80px 100px',
        gap: 80,
      }}>
        {/* Cover */}
        <div style={{
          width: 320,
          height: 460,
          borderRadius: 20,
          overflow: 'hidden',
          flexShrink: 0,
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}>
          {cover ? (
            <img src={cover} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/>
          ) : (
            <div style={{ width: '100%', height: '100%', background: '#1a1a26', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#555577' }}>
              Sem imagem
            </div>
          )}
        </div>

        {/* Info */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <h1 style={{ fontSize: 60, fontWeight: 900, marginBottom: 16, lineHeight: 1.2 }}>
            {item.name || item.title}
          </h1>

          <div style={{ display: 'flex', gap: 24, marginBottom: 32, flexWrap: 'wrap' }}>
            {item.year && <Tag>{item.year}</Tag>}
            {item.duration && <Tag>{item.duration}</Tag>}
            {item.score && <Tag>⭐ {item.score}</Tag>}
            {item.genre && <Tag>{item.genre}</Tag>}
          </div>

          <p style={{
            fontSize: 26,
            color: '#cccce0',
            lineHeight: 1.7,
            maxWidth: 900,
            marginBottom: 60,
            display: '-webkit-box',
            WebkitLineClamp: 4,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}>
            {item.description || item.desc || 'Sem descrição disponível.'}
          </p>

          {/* Action buttons */}
          <div style={{ display: 'flex', gap: 28 }}>
            <ActionBtn
              label={playLoading ? 'Carregando...' : '▶  Assistir'}
              primary
              focused={actionIndex === 0}
              onClick={handlePlay}
            />
            <ActionBtn
              label={isFav ? '♥  Favorito' : '♡  Favoritar'}
              focused={actionIndex === 1}
              onClick={handleFavorite}
            />
            <ActionBtn
              label="← Voltar"
              focused={actionIndex === 2}
              onClick={goBack}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function Tag({ children }) {
  return (
    <span style={{
      background: 'rgba(255,255,255,0.1)',
      borderRadius: 8,
      padding: '6px 20px',
      fontSize: 24,
      color: '#cccce0',
    }}>
      {children}
    </span>
  );
}

function ActionBtn({ label, focused, primary, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        height: 72,
        padding: '0 48px',
        borderRadius: 12,
        border: focused ? '3px solid #e50914' : '3px solid rgba(255,255,255,0.2)',
        background: primary
          ? (focused ? '#ff1a1a' : '#e50914')
          : (focused ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.05)'),
        color: '#fff',
        fontSize: 30,
        fontWeight: 700,
        cursor: 'pointer',
        transform: focused ? 'scale(1.05)' : 'scale(1)',
        transition: 'all 0.15s',
      }}
    >
      {label}
    </button>
  );
}
