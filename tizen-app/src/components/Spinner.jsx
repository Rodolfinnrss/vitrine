import React from 'react';

export default function Spinner({ size = 60, color = '#e50914' }) {
  return (
    <div style={{
      width: size,
      height: size,
      border: `6px solid rgba(255,255,255,0.1)`,
      borderTop: `6px solid ${color}`,
      borderRadius: '50%',
      animation: 'spin 0.8s linear infinite',
    }}/>
  );
}
