import React, { useState, useRef, useEffect } from 'react';
import { useApp, SCREENS } from '../store/AppContext';
import { login } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';

const FIELDS = ['username', 'password', 'submit', 'qr'];

export default function LoginScreen() {
  const { navigate, login: doLogin, showToast } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(0);
  const inputRefs = useRef([null, null, null, null]);

  useEffect(() => {
    inputRefs.current[focused]?.focus();
  }, [focused]);

  useKeyNav({
    [TV_KEYS.DOWN]: () => setFocused(f => Math.min(f + 1, FIELDS.length - 1)),
    [TV_KEYS.UP]: () => setFocused(f => Math.max(f - 1, 0)),
    [TV_KEYS.ENTER]: () => handleEnter(),
    [TV_KEYS.BACK]: () => {
      if (typeof window.tizen !== 'undefined') window.tizen.application.exit();
    },
  }, [focused, username, password]);

  async function handleEnter() {
    if (focused === 2) await handleLogin();
    else if (focused === 3) navigate(SCREENS.LOGIN); // QR placeholder
    else inputRefs.current[focused]?.focus();
  }

  async function handleLogin() {
    if (!username.trim() || !password.trim()) {
      showToast('Por favor preencha usuário e senha', 'warning');
      return;
    }
    setLoading(true);
    try {
      const res = await login({ account: username.trim(), password: password.trim() });
      if (res?.data?.token) {
        doLogin(res.data.userInfo, res.data.token);
        navigate(SCREENS.HOME);
      } else {
        showToast(res?.msg || 'Falha no login', 'error');
      }
    } catch {
      showToast('Erro de conexão', 'error');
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
      {/* Left panel */}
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
        <div style={{
          marginTop: 60,
          width: 200,
          height: 4,
          background: 'rgba(229,9,20,0.3)',
          borderRadius: 2,
        }}>
          <div style={{ width: '100%', height: '100%', background: '#e50914', borderRadius: 2 }}/>
        </div>
      </div>

      {/* Right panel - form */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 80,
      }}>
        <div style={{
          background: '#12121a',
          borderRadius: 24,
          padding: 60,
          width: 680,
          border: '1px solid #252538',
        }}>
          <h2 style={{ fontSize: 44, fontWeight: 700, marginBottom: 48, textAlign: 'center' }}>
            Entrar
          </h2>

          <div style={{ marginBottom: 32 }}>
            <label style={{ fontSize: 24, color: '#9999bb', display: 'block', marginBottom: 12 }}>
              Usuário / Email
            </label>
            <input
              ref={el => inputRefs.current[0] = el}
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              onFocus={() => setFocused(0)}
              style={inputStyle(isFocused(0))}
            />
          </div>

          <div style={{ marginBottom: 48 }}>
            <label style={{ fontSize: 24, color: '#9999bb', display: 'block', marginBottom: 12 }}>
              Senha
            </label>
            <input
              ref={el => inputRefs.current[1] = el}
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              onFocus={() => setFocused(1)}
              style={inputStyle(isFocused(1))}
            />
          </div>

          <button
            ref={el => inputRefs.current[2] = el}
            onClick={handleLogin}
            onFocus={() => setFocused(2)}
            disabled={loading}
            style={{
              width: '100%',
              height: 72,
              borderRadius: 12,
              border: 'none',
              background: isFocused(2) ? '#ff1a1a' : '#e50914',
              color: '#fff',
              fontSize: 32,
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s',
              transform: isFocused(2) ? 'scale(1.03)' : 'scale(1)',
              outline: isFocused(2) ? '4px solid rgba(229,9,20,0.4)' : 'none',
              outlineOffset: 4,
            }}
          >
            {loading ? 'Entrando...' : 'Entrar'}
          </button>

          <button
            ref={el => inputRefs.current[3] = el}
            onFocus={() => setFocused(3)}
            style={{
              width: '100%',
              height: 64,
              borderRadius: 12,
              border: `2px solid ${isFocused(3) ? '#e50914' : '#252538'}`,
              background: 'transparent',
              color: isFocused(3) ? '#fff' : '#9999bb',
              fontSize: 28,
              fontWeight: 600,
              cursor: 'pointer',
              marginTop: 20,
              transition: 'all 0.15s',
              transform: isFocused(3) ? 'scale(1.03)' : 'scale(1)',
            }}
          >
            Entrar com QR Code
          </button>
        </div>
      </div>
    </div>
  );
}

function inputStyle(isFocused) {
  return {
    width: '100%',
    height: 68,
    borderRadius: 10,
    border: `2px solid ${isFocused ? '#e50914' : '#252538'}`,
    background: isFocused ? '#1e1e30' : '#12121a',
    color: '#fff',
    fontSize: 30,
    padding: '0 24px',
    outline: 'none',
    transition: 'all 0.15s',
  };
}
