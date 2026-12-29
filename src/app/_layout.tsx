
import { Stack } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';

import { MenuProvider } from '../context/MenuContext';
import { OperationsProvider } from '../context/OperationsContext';
import { GlobalMenu } from '../components/GlobalMenu';
import { AccountsProvider } from '../context/AccountsContext';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#CAEAE1',
        }}
      />
    );
  }


    return (
    <SafeAreaProvider>
        <OperationsProvider>
        <AccountsProvider>
            <MenuProvider>
            <Stack screenOptions={{ headerShown: false }} />
            <GlobalMenu />
            </MenuProvider>
        </AccountsProvider>
        </OperationsProvider>
    </SafeAreaProvider>
    );
}
