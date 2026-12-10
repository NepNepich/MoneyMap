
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

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!fontsLoaded) {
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
        <MenuProvider>
          <Stack screenOptions={{ headerShown: false }} />
          <GlobalMenu />
        </MenuProvider>
      </OperationsProvider>
    </SafeAreaProvider>
  );
}
