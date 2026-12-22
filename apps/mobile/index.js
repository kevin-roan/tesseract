import 'expo-router/entry';

import { AppRegistry, Platform } from 'react-native';

if (Platform.OS === 'android') {
  AppRegistry.registerComponent('TesseractFloatingChat', () => require('./src/features/floating-chat/window').default);
}
