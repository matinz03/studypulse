import { requireNativeModule, requireNativeView } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, StyleSheet, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

type SiteTheme = { background: string; light: boolean };
const androidDownloads = 'https://v2.study.matinz03.tech/android/';
const focusModule = requireNativeModule<{ getInstalledVersionCode(): number }>('FocusAndroid');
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

  useEffect(() => {
    const installed = focusModule.getInstalledVersionCode();
    let request: AbortController | undefined;
    let offeredVersion = installed;

    async function checkForUpdate() {
      request?.abort();
      const current = new AbortController();
      request = current;
      const timeout = setTimeout(() => current.abort(), 8_000);
      try {
        const response = await fetch(androidDownloads + 'latest.json', {
          headers: { 'Cache-Control': 'no-cache' },
          signal: current.signal,
        });
        if (!response.ok) return;
        const release = await response.json();
        if (current.signal.aborted || AppState.currentState === 'background' ||
            !Number.isSafeInteger(release?.versionCode) || release.versionCode <= offeredVersion ||
            typeof release.version !== 'string' || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(release.version)) return;

        offeredVersion = release.versionCode;
        Alert.alert('StudyPulse update available', `Version ${release.version} is ready to download.`, [
          { text: 'Later', style: 'cancel' },
          { text: 'Download update', onPress: () => void Linking.openURL(androidDownloads).catch(() => {
            Alert.alert('Couldn’t open the download page', 'Open StudyPulse in your browser and choose Download for Android.');
          }) },
        ]);
      } catch {
        // The next launch or return to the foreground will retry.
      } finally {
        clearTimeout(timeout);
        if (request === current) request = undefined;
      }
    }

    if (AppState.currentState !== 'background') void checkForUpdate();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void checkForUpdate();
      else request?.abort();
    });
    return () => {
      subscription.remove();
      request?.abort();
    };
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
