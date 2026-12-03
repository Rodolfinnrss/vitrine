import React, { createContext, useContext, useReducer, useCallback } from 'react';
import { setAuthToken, setServerConfig, clearAuth, getAuthToken, getServerConfig } from '../api/client';
import { exitApp } from '../hooks/useKeyNav';

const AppContext = createContext(null);

const SCREENS = {
  SPLASH: 'splash',
  LOGIN: 'login',
  HOME: 'home',
  LIVE: 'live',
  PLAYER: 'player',
  VOD_DETAIL: 'vod_detail',
  VOD_CATEGORY: 'vod_category',
  SEARCH: 'search',
  USER_CENTER: 'user_center',
  PURCHASE: 'purchase',
  SETTINGS: 'settings',
};

const initialState = {
  screen: SCREENS.SPLASH,
  screenHistory: [],
  user: null,
  serverConfig: getServerConfig(),
  token: getAuthToken(),
  playerData: null,
  detailData: null,
  categoryData: null,
  searchQuery: '',
  toast: null,
  loading: false,
};

function reducer(state, action) {
  switch (action.type) {
    case 'NAVIGATE': {
      let history = state.screenHistory;
      if (action.reset) history = [];
      else if (state.screen !== SCREENS.SPLASH) history = [...history, state.screen];
      return { ...state, screen: action.screen, screenHistory: history, ...action.data };
    }
    case 'GO_BACK': {
      if (!state.screenHistory.length) return state;
      const history = [...state.screenHistory];
      const prev = history.pop();
      return { ...state, screen: prev, screenHistory: history };
    }
    case 'SET_USER':
      return { ...state, user: action.user, token: action.token };
    case 'SET_SERVER_CONFIG':
      return { ...state, serverConfig: action.config };
    case 'LOGOUT':
      return { ...initialState, screen: SCREENS.LOGIN, serverConfig: state.serverConfig, user: null, token: null };
    case 'SET_TOAST':
      return { ...state, toast: action.toast };
    case 'CLEAR_TOAST':
      return { ...state, toast: null };
    case 'SET_LOADING':
      return { ...state, loading: action.loading };
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const navigate = useCallback((screen, data = {}, opts = {}) => {
    dispatch({ type: 'NAVIGATE', screen, data, reset: opts.reset });
  }, []);

  const goBack = useCallback(() => {
    if (state.screenHistory.length === 0) {
      exitApp();
      return;
    }
    dispatch({ type: 'GO_BACK' });
  }, [state.screenHistory]);

  const login = useCallback((user, token) => {
    setAuthToken(token);
    dispatch({ type: 'SET_USER', user, token });
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    dispatch({ type: 'LOGOUT' });
  }, []);

  const configureServer = useCallback((config) => {
    setServerConfig(config);
    dispatch({ type: 'SET_SERVER_CONFIG', config });
  }, []);

  const showToast = useCallback((message, type = 'info', duration = 3000) => {
    dispatch({ type: 'SET_TOAST', toast: { message, type } });
    setTimeout(() => dispatch({ type: 'CLEAR_TOAST' }), duration);
  }, []);

  const setLoading = useCallback((loading) => {
    dispatch({ type: 'SET_LOADING', loading });
  }, []);

  return (
    <AppContext.Provider value={{
      ...state,
      SCREENS,
      navigate,
      goBack,
      login,
      logout,
      configureServer,
      showToast,
      setLoading,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

export { SCREENS };
