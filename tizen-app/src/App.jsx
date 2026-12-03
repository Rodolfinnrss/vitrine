import React from 'react';
import { AppProvider, useApp, SCREENS } from './store/AppContext';
import Toast from './components/Toast';
import SplashScreen from './screens/SplashScreen';
import LoginScreen from './screens/LoginScreen';
import HomeScreen from './screens/HomeScreen';
import LiveTVScreen from './screens/LiveTVScreen';
import PlayerScreen from './screens/PlayerScreen';
import VODDetailScreen from './screens/VODDetailScreen';
import SearchScreen from './screens/SearchScreen';
import UserCenterScreen from './screens/UserCenterScreen';
import PurchaseScreen from './screens/PurchaseScreen';

function Router() {
  const { screen } = useApp();

  return (
    <>
      {screen === SCREENS.SPLASH && <SplashScreen />}
      {screen === SCREENS.LOGIN && <LoginScreen />}
      {screen === SCREENS.HOME && <HomeScreen />}
      {screen === SCREENS.LIVE && <LiveTVScreen />}
      {screen === SCREENS.PLAYER && <PlayerScreen />}
      {screen === SCREENS.VOD_DETAIL && <VODDetailScreen />}
      {screen === SCREENS.VOD_CATEGORY && <HomeScreen />}
      {screen === SCREENS.SEARCH && <SearchScreen />}
      {screen === SCREENS.USER_CENTER && <UserCenterScreen />}
      {screen === SCREENS.PURCHASE && <PurchaseScreen />}
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateX(-50%) translateY(20px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
      <Router />
    </AppProvider>
  );
}
