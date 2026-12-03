import React from 'react';
import { useApp } from '../store/AppContext';

export default function Toast() {
  const { toast } = useApp();
  if (!toast) return null;

  const colors = {
    info: '#1a73e8',
    success: '#34a853',
    error: '#ea4335',
    warning: '#fbbc04',
  };

  return (
    <div style={{
      position: 'fixed',
      bottom: 80,
      left: '50%',
      transform: 'translateX(-50%)',
      background: colors[toast.type] || colors.info,
      color: '#fff',
      padding: '20px 48px',
      borderRadius: 12,
      fontSize: 32,
      fontWeight: 600,
      zIndex: 9999,
      boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
      whiteSpace: 'nowrap',
      animation: 'fadeInUp 0.2s ease',
    }}>
      {toast.message}
    </div>
  );
}
