import React from 'react';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/game';
import { SplashScreen } from '../screens/SplashScreen/SplashScreen';
import { HomeScreen } from '../screens/HomeScreen/HomeScreen';
import { GalaxyMapScreen } from '../screens/GalaxyMapScreen/GalaxyMapScreen';
import { GameScreen } from '../screens/GameScreen/GameScreen';
import { LevelCompleteScreen } from '../screens/LevelCompleteScreen/LevelCompleteScreen';
import { LevelFailedScreen } from '../screens/LevelFailedScreen/LevelFailedScreen';
import { SkyTransitScreen } from '../screens/SkyTransitScreen/SkyTransitScreen';
import { SettingsScreen } from '../screens/SettingsScreen/SettingsScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const SPACE_NAV_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: '#050814',
    card: '#050814',
  },
};

export function AppNavigator() {
  return (
    <NavigationContainer theme={SPACE_NAV_THEME}>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: '#050814' },
        }}
      >
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="GalaxyMap" component={GalaxyMapScreen} />
        <Stack.Screen name="Game" component={GameScreen} />
        <Stack.Screen name="LevelComplete" component={LevelCompleteScreen} />
        <Stack.Screen name="LevelFailed" component={LevelFailedScreen} />
        <Stack.Screen name="SkyTransit" component={SkyTransitScreen} options={{ animation: 'none' }} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
