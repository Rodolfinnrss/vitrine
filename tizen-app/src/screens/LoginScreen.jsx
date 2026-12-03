import React, { useState, useRef, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { login } from '../api/endpoints';
import { setDemo } from '../api/client';
import { useKeyNav, TV_KEYS, exitApp } from '../hooks/useKeyNav';

const FIELD_COUNT = 5; // usuário, senha, entrar, QR, demonstração

export default function LoginScreen() {
  const { navigate, login: doLogin, showToast } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(0);
  const refs = useRef([]);

  useEffect(() => {
    refs.current[focused]?.focus();
  }, [focused]);

  useKeyNav({
    [TV_KEYS.DOWN]: () => setFocused(f => Math.min(f + 1, FIELD_COUNT - 1)),
    [TV_KEYS.UP]: () => setFocused(f => Math.max(f - 1, 0)),
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => exitApp(),
  }, [focused, username, password]);

  function handleEnter() {
    if (focused === 2) handleLogin();
    else if (focused === 3) showQr();
    else if (focused === 4) enterDemo();
    else setFocused(f => f + 1);
  }

  function showQr() {
    showToast('Login por QR Code ainda não disponível', 'info');
  }

  function enterDemo() {
    setDemo(true);
    doLogin({ account: 'demo', nickname: 'Visitante' }, 'demo-token');
    navigate(SCREENS.HOME, {}, { reset: true });
  }

  async function handleLogin() {
    if (!username.trim() || !password.trim()) {
      showToast('Por favor preencha usuário e senha', 'warning');
      return;
    }
    setLoading(true);
    try {
      setDemo(false);
      const res = await login({ account: username.trim(), password: password.trim() });
      const d = res?.data;
      const token = d?.token || d?.accessToken || d?.authToken;
      if (token) {
        const userInfo = d.userInfo || d.user || {
          account:  d.account  || d.userName   || d.username || username.trim(),
          nickname: d.nickName || d.nickname   || d.displayName || username.trim(),
          headPic:  d.headPic  || d.avatar     || d.headImg || '',
        };
        doLogin(userInfo, token);
        navigate(SCREENS.HOME, {}, { reset: true });
      } else {
        showToast(res?.msg || res?.message || d?.msg || 'Falha no login', 'error');
      }
    } catch {
      showToast('Erro de conexão com o servidor', 'error');
    } finally {
      setLoading(false);
    }
  }

  const isFocused = (i) => focused === i;

  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      background: 'linear-gradient(135deg, #0a0a0f 0%, #1a0510 50%, #0a0a0f 100%)',
    }}>
      <div style={{
        width: 800,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 80,
      }}>
        <div style={{ fontSize: 72, fontWeight: 900, color: '#e50914', marginBottom: 16 }}>
          UniqueTV
        </div>
        <div style={{ fontSize: 28, color: '#9999bb', textAlign: 'center', lineHeight: 1.6 }}>
          Sua plataforma de streaming
        </div>
        <div style={{ marginTop: 60, width: 200, height: 4, background: '#e50914', borderRadius: 2 }}/>
      </div>

      <div style={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 60,
      }}>
        <div style={{
          background: '#12121a',
          borderRadius: 24,
          padding: '48px 60px',
          width: 680,
          border: '1px solid #252538',
        }}>
          <h2 style={{ fontSize: 44, fontWeight: 700, marginBottom: 36, textAlign: 'center' }}>
            Entrar
          </h2>

          <label style={labelStyle}>Usuário / Email</label>
          <input
            ref={el => refs.current[0] = el}
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            onFocus={() => setFocused(0)}
            style={{ ...inputStyle(isFocused(0)), marginBottom: 28 }}
          />

          <label style={labelStyle}>Senha</label>
          <input
            ref={el => refs.current[1] = el}
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            onFocus={() => setFocused(1)}
            style={{ ...inputStyle(isFocused(1)), marginBottom: 40 }}
          />

          <button
            ref={el => refs.current[2] = el}
            onClick={handleLogin}
            onFocus={() => setFocused(2)}
            disabled={loading}
            style={{
              ...buttonStyle(isFocused(2)),
              height: 72,
              border: 'none',
              background: isFocused(2) ? '#ff1a1a' : '#e50914',
              color: '#fff',
              fontSize: 32,
            }}
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>

          <button
            ref={el => refs.current[3] = el}
            onClick={showQr}
            onFocus={() => setFocused(3)}
            style={secondaryStyle(isFocused(3))}
          >
            Entrar com QR Code
          </button>

          <button
            ref={el => refs.current[4] = el}
            onClick={enterDemo}
            onFocus={() => setFocused(4)}
            style={secondaryStyle(isFocused(4))}
          >
            Modo demonstração
          </button>
        </div>
      </div>
    </div>
  );
}

const labelStyle = { fontSize: 24, color: '#9999bb', display: 'block', marginBottom: 12 };

function inputStyle(isFocused) {
  return {
    display: 'block',
    width: '100%',
    height: 68,
    borderRadius: 10,
    border: `2px solid ${isFocused ? '#e50914' : '#252538'}`,
    background: isFocused ? '#1e1e30' : '#0e0e16',
    color: '#fff',
    fontSize: 30,
    padding: '0 24px',
    outline: 'none',
  };
}

function buttonStyle(isFocused) {
  return {
    display: 'block',
    width: '100%',
    borderRadius: 12,
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'transform 0.15s',
    transform: isFocused ? 'scale(1.03)' : 'scale(1)',
  };
}

function secondaryStyle(isFocused) {
  return {
    ...buttonStyle(isFocused),
    height: 64,
    marginTop: 20,
    border: `2px solid ${isFocused ? '#e50914' : '#252538'}`,
    background: isFocused ? 'rgba(229,9,20,0.12)' : 'transparent',
    color: isFocused ? '#fff' : '#9999bb',
    fontSize: 28,
  };
}
