import React, { useState, useEffect } from 'react';
import { useApp } from '../store/AppContext';
import { getPackageCustomization, apkQueryCoupon } from '../api/endpoints';
import { useKeyNav, TV_KEYS } from '../hooks/useKeyNav';
import Spinner from '../components/Spinner';

export default function PurchaseScreen() {
  const { goBack, showToast } = useApp();
  const [packages, setPackages] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pkgIndex, setPkgIndex] = useState(0);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [pkgRes, couponRes] = await Promise.all([
        getPackageCustomization(),
        apkQueryCoupon(),
      ]);
      setPackages(pkgRes?.data || []);
      setCoupons(couponRes?.data || []);
    } catch {}
    finally { setLoading(false); }
  }

  useKeyNav({
    [TV_KEYS.LEFT]: () => setPkgIndex(i => Math.max(i - 1, 0)),
    [TV_KEYS.RIGHT]: () => setPkgIndex(i => Math.min(i + 1, packages.length - 1)),
    [TV_KEYS.ENTER]: () => showToast('Use o app mobile para comprar planos', 'info', 4000),
    [TV_KEYS.BACK]: () => goBack(),
  }, [pkgIndex, packages]);

  if (loading) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0a0f' }}>
        <Spinner size={80}/>
      </div>
    );
  }

  return (
    <div style={{ padding: '80px 100px', background: '#0a0a0f', height: '100%' }}>
      <h1 style={{ fontSize: 56, fontWeight: 900, marginBottom: 60, color: '#fff' }}>Escolha seu Plano</h1>

      <div style={{ display: 'flex', gap: 40, justifyContent: 'center' }}>
        {packages.map((pkg, i) => {
          const focused = pkgIndex === i;
          return (
            <div
              key={i}
              onClick={() => setPkgIndex(i)}
              style={{
                width: 360,
                background: focused ? '#1e0a1a' : '#12121a',
                borderRadius: 24,
                padding: 48,
                border: `3px solid ${focused ? '#e50914' : '#252538'}`,
                transform: focused ? 'scale(1.05)' : 'scale(1)',
                transition: 'all 0.2s',
                cursor: 'pointer',
                textAlign: 'center',
                position: 'relative',
              }}
            >
              {pkg.recommend && (
                <div style={{
                  position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)',
                  background: '#e50914', color: '#fff', borderRadius: 20,
                  padding: '6px 24px', fontSize: 22, fontWeight: 700,
                }}>
                  POPULAR
                </div>
              )}
              <div style={{ fontSize: 32, fontWeight: 700, marginBottom: 20 }}>
                {pkg.name || `Plano ${i + 1}`}
              </div>
              <div style={{ fontSize: 52, fontWeight: 900, color: focused ? '#e50914' : '#fff', marginBottom: 8, whiteSpace: 'nowrap' }}>
                {pkg.price || '—'}
              </div>
              <div style={{ fontSize: 24, color: '#9999bb', marginBottom: 36 }}>
                {pkg.duration || 'por mês'}
              </div>
              <div style={{
                height: 64, lineHeight: '64px',
                background: focused ? '#e50914' : '#252538',
                borderRadius: 12,
                fontSize: 28, fontWeight: 700,
                transition: 'all 0.15s',
              }}>
                Selecionar
              </div>
            </div>
          );
        })}
      </div>

      {packages.length === 0 && (
        <div style={{ textAlign: 'center', color: '#555577', fontSize: 32, marginTop: 60 }}>
          Nenhum plano disponível
        </div>
      )}

      <div style={{ textAlign: 'center', marginTop: 60, color: '#9999bb', fontSize: 24 }}>
        Para efetuar a compra, utilize o aplicativo no celular
      </div>
    </div>
  );
}
