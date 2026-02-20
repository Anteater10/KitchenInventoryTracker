import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import App from './_layout';

export default function Main() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <App />
    </GestureHandlerRootView>
  );
}
