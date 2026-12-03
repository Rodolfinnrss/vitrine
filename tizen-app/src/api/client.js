import { mockResponse } from './mock';

const CONFIG_KEY = 'unitv_server_config';
const DEMO_KEY = 'unitv_demo';

export function isDemo() {
  try { return localStorage.getItem(DEMO_KEY) === '1'; } catch (e) { return false; }
}

export function setDemo(on) {
  try {
    if (on) localStorage.setItem(DEMO_KEY, '1');
    else localStorage.removeItem(DEMO_KEY);
  } catch (e) {}
}

let serverConfig = null;

export function setServerConfig(config) {
  serverConfig = config;
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {}
}

export function getServerConfig() {
  if (serverConfig) return serverConfig;
  try {
    const stored = localStorage.getItem(CONFIG_KEY);
    if (stored) {
      serverConfig = JSON.parse(stored);
      return serverConfig;
    }
  } catch {}
  return null;
}

function buildBaseUrl() {
  const cfg = getServerConfig();
  if (!cfg) return '';
  const protocol = cfg.agreement || 'https';
  const ip = cfg.ip || '';
  return `${protocol}://${ip}`;
}

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
  try { localStorage.setItem('unitv_token', token); } catch {}
}

export function getAuthToken() {
  if (authToken) return authToken;
  try { authToken = localStorage.getItem('unitv_token'); } catch {}
  return authToken;
}

export function clearAuth() {
  authToken = null;
  try {
    localStorage.removeItem('unitv_token');
    localStorage.removeItem('unitv_user');
    localStorage.removeItem(DEMO_KEY);
  } catch {}
}

async function request(endpoint, options = {}) {
  if (isDemo()) return mockResponse(endpoint, options.body);
  const base = buildBaseUrl();
  if (!base) return mockResponse(endpoint, options.body);
  const url = `${base}/${endpoint}`;
  const token = getAuthToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  return res.json();
}

export const api = {
  get: (endpoint, params) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request(`${endpoint}${qs}`);
  },
  post: (endpoint, body) => request(endpoint, { method: 'POST', body }),
};
