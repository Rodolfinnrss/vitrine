import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';

function fitToScreen() {
  const root = document.getElementById('root');
  const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  root.style.transform = `scale(${scale})`;
  root.style.left = `${(window.innerWidth - 1920 * scale) / 2}px`;
  root.style.top = `${(window.innerHeight - 1080 * scale) / 2}px`;
}

fitToScreen();
window.addEventListener('resize', fitToScreen);

createRoot(document.getElementById('root')).render(<App />);
