import { requireNativeView } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

type SiteTheme = { background: string; light: boolean };
const StudyPulseWeb = requireNativeView<ViewProps & {
  focusRequest: number;
  onSiteTheme: (event: NativeSyntheticEvent<SiteTheme>) => void;
}>('FocusAndroid');

export default function App() {
  const [theme, setTheme] = useState<SiteTheme>({ background: '#111511', light: false });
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
      <SafeAreaView style={[styles.fill, { backgroundColor: theme.background }]}>
        <StatusBar style={theme.light ? 'dark' : 'light'} />
        <StudyPulseWeb style={styles.fill} focusRequest={focusRequest} onSiteTheme={event => setTheme(event.nativeEvent)} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
