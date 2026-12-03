import React, { useState, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { getPerson, getAuthInfo, logout as apiLogout, getFavorite, getDeviceList } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

const MENU_ITEMS = [
  { id: 'profile', label: '👤 Meu Perfil' },
  { id: 'subscription', label: '⭐ Minha Assinatura' },
  { id: 'favorites', label: '♥ Favoritos' },
  { id: 'devices', label: '📺 Dispositivos' },
  { id: 'purchase', label: '🛒 Planos' },
  { id: 'logout', label: '🚪 Sair' },
];

export default function UserCenterScreen() {
  const { navigate, goBack, logout, showToast } = useApp();
  const [menuIndex, setMenuIndex] = useState(0);
  const [user, setUser] = useState(null);
  const [authInfo, setAuthInfo] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('profile');
  const [zone, setZone] = useState('menu');

  useEffect(() => {
    loadUserData();
  }, []);

  async function loadUserData() {
    setLoading(true);
    try {
      const [personRes, authRes] = await Promise.all([getPerson(), getAuthInfo()]);
      setUser(personRes?.data);
      setAuthInfo(authRes?.data);
    } catch {}
    finally { setLoading(false); }
  }

  useKeyNav({
    [TV_KEYS.UP]: () => setMenuIndex(i => Math.max(i - 1, 0)),
    [TV_KEYS.DOWN]: () => setMenuIndex(i => Math.min(i + 1, MENU_ITEMS.length - 1)),
    [TV_KEYS.RIGHT]: () => setZone('content'),
    [TV_KEYS.LEFT]: () => setZone('menu'),
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => goBack(),
  }, [menuIndex, zone]);

  async function handleEnter() {
    const item = MENU_ITEMS[menuIndex];
    if (item.id === 'logout') {
      try { await apiLogout(); } catch {}
      logout();
      return;
    }
    if (item.id === 'purchase') {
      navigate(SCREENS.PURCHASE);
      return;
    }
    if (item.id === 'favorites' && !favorites.length) {
      const res = await getFavorite({ page: 1, pageSize: 30 }).catch(() => null);
      setFavorites(res?.data?.list || []);
    }
    if (item.id === 'devices' && !devices.length) {
      const res = await getDeviceList().catch(() => null);
      setDevices(res?.data || []);
    }
    setActiveSection(item.id);
    setZone('content');
  }

  if (loading) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0f' }}>
        <Spinner size={80}/>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100%', background: '#0a0a0f' }}>
      {/* Menu sidebar */}
      <div style={{
        width: 380,
        height: '100%',
        background: '#080810',
        borderRight: '1px solid #1a1a26',
        padding: '60px 0',
        display: 'flex',
        flexDirection: 'column',
      }}>
        <div style={{ padding: '0 40px 48px' }}>
          <div style={{ fontSize: 72, textAlign: 'center', marginBottom: 16 }}>
            {user?.avatar ? <img src={user.avatar} style={{ width: 80, height: 80, borderRadius: '50%' }} alt="avatar"/> : '👤'}
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, textAlign: 'center' }}>
            {user?.nickname || user?.account || 'Usuário'}
          </div>
          {authInfo?.expireTime && (
            <div style={{ fontSize: 22, color: '#9999bb', textAlign: 'center', marginTop: 8 }}>
              VIP até {new Date(authInfo.expireTime).toLocaleDateString('pt-BR')}
            </div>
          )}
        </div>

        {MENU_ITEMS.map((item, i) => (
          <div
            key={item.id}
            onClick={() => { setMenuIndex(i); setZone('menu'); }}
            style={{
              padding: '22px 40px',
              fontSize: 28,
              color: menuIndex === i && zone === 'menu' ? '#fff' : '#9999bb',
              background: menuIndex === i && zone === 'menu' ? 'rgba(229,9,20,0.15)' : 'transparent',
              borderLeft: menuIndex === i && zone === 'menu' ? '4px solid #e50914' : '4px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s',
              fontWeight: menuIndex === i && zone === 'menu' ? 700 : 400,
            }}
          >
            {item.label}
          </div>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, padding: '60px 80px', overflowY: 'hidden' }}>
        {activeSection === 'profile' && <ProfileSection user={user} authInfo={authInfo}/>}
        {activeSection === 'subscription' && <SubscriptionSection authInfo={authInfo}/>}
        {activeSection === 'favorites' && <FavoritesSection items={favorites}/>}
        {activeSection === 'devices' && <DevicesSection devices={devices}/>}
      </div>
    </div>
  );
}

function ProfileSection({ user, authInfo }) {
  const rows = [
    { label: 'Conta', value: user?.account },
    { label: 'Email', value: user?.email || '-' },
    { label: 'Telefone', value: user?.phone || '-' },
    { label: 'Código de convite', value: user?.inviteCode || '-' },
  ];
  return (
    <div>
      <h2 style={{ fontSize: 44, fontWeight: 700, marginBottom: 48 }}>Meu Perfil</h2>
      {rows.map(r => (
        <div key={r.label} style={{
          display: 'flex',
          borderBottom: '1px solid #1a1a26',
          padding: '24px 0',
          gap: 40,
        }}>
          <span style={{ width: 240, fontSize: 26, color: '#9999bb' }}>{r.label}</span>
          <span style={{ fontSize: 28, color: '#fff' }}>{r.value}</span>
        </div>
      ))}
    </div>
  );
}

function SubscriptionSection({ authInfo }) {
  return (
    <div>
      <h2 style={{ fontSize: 44, fontWeight: 700, marginBottom: 48 }}>Minha Assinatura</h2>
      {authInfo ? (
        <div style={{
          background: '#12121a',
          borderRadius: 20,
          padding: 48,
          border: '2px solid #252538',
        }}>
          <div style={{ fontSize: 32, color: '#e50914', fontWeight: 700, marginBottom: 20 }}>
            {authInfo.packageName || 'Plano Ativo'}
          </div>
          {authInfo.expireTime && (
            <div style={{ fontSize: 26, color: '#9999bb' }}>
              Válido até: {new Date(authInfo.expireTime).toLocaleDateString('pt-BR')}
            </div>
          )}
        </div>
      ) : (
        <div style={{ fontSize: 28, color: '#555577' }}>Nenhuma assinatura ativa</div>
      )}
    </div>
  );
}

function FavoritesSection({ items }) {
  if (!items.length) return <div style={{ fontSize: 28, color: '#555577' }}>Nenhum favorito ainda</div>;
  return (
    <div>
      <h2 style={{ fontSize: 44, fontWeight: 700, marginBottom: 48 }}>Favoritos</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 24 }}>
        {items.map((item, i) => (
          <div key={i} style={{ background: '#12121a', borderRadius: 12, overflow: 'hidden' }}>
            {(item.coverUrl || item.cover) && (
              <img src={item.coverUrl || item.cover} alt={item.name} style={{ width: '100%', aspectRatio: '2/3', objectFit: 'cover' }} onError={e => e.target.style.display='none'}/>
            )}
            <div style={{ padding: '10px 12px', fontSize: 22, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name || item.title}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DevicesSection({ devices }) {
  if (!devices.length) return <div style={{ fontSize: 28, color: '#555577' }}>Nenhum dispositivo registrado</div>;
  return (
    <div>
      <h2 style={{ fontSize: 44, fontWeight: 700, marginBottom: 48 }}>Dispositivos</h2>
      {devices.map((d, i) => (
        <div key={i} style={{
          background: '#12121a', borderRadius: 16, padding: 32,
          border: '1px solid #1a1a26', marginBottom: 20,
          display: 'flex', alignItems: 'center', gap: 32,
        }}>
          <span style={{ fontSize: 48 }}>📺</span>
          <div>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{d.deviceName || `Dispositivo ${i + 1}`}</div>
            <div style={{ fontSize: 22, color: '#9999bb', marginTop: 6 }}>
              Último acesso: {d.lastLoginTime ? new Date(d.lastLoginTime).toLocaleString('pt-BR') : 'Desconhecido'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
