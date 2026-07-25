import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { AuthProvider, useAuth } from '@/context/auth-context';
import {
  ConnectionErrorScreen,
  LoadingScreen,
  LoginScreen,
  PasswordChangeScreen,
} from '@/screens/auth-screens';

void SplashScreen.preventAutoHideAsync();

function AppGate() {
  const { status } = useAuth();
  const colorScheme = useColorScheme();

  useEffect(() => {
    if (status !== 'loading') {
      void SplashScreen.hideAsync();
    }
  }, [status]);

  if (status === 'loading') {
    return <LoadingScreen />;
  }
  if (status === 'signedOut') {
    return <LoginScreen />;
  }
  if (status === 'passwordChangeRequired') {
    return <PasswordChangeScreen />;
  }
  if (status === 'connectionError') {
    return <ConnectionErrorScreen />;
  }

  return (
    <>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <AppTabs />
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AppGate />
    </AuthProvider>
  );
}
