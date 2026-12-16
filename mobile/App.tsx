import { requireNativeView } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, useColorScheme, type ViewProps } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const StudyPulseWeb = requireNativeView<ViewProps & { focusRequest: number }>('FocusAndroid');

export default function App() {
  const dark = useColorScheme() === 'dark';
  const [focusRequest, requestFocus] = useState(0);

  useEffect(() => {
    const open = (url: string | null | undefined) => {
      if (url === 'studypulse://focus') requestFocus(value => value + 1);
    };
    void Linking.getInitialURL().then(open);
    const subscription = Linking.addEventListener('url', event => open(event.url));
    return () => subscription.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.fill, { backgroundColor: dark ? '#141a16' : '#f5f7f3' }]}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <StudyPulseWeb style={styles.fill} focusRequest={focusRequest} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
