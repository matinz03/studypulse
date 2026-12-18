async function showLatestRelease() {
  const download = document.getElementById('download');
  const status = document.getElementById('release-status');
  try {
    const response = await fetch('/android/latest.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Release unavailable');
    const { version, bytes } = await response.json();
    if (typeof version !== 'string' || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version) ||
        !Number.isSafeInteger(bytes) || bytes < 1) throw new Error('Invalid release');
    download.href = '/android/releases/StudyPulse-' + version + '.apk';
    download.hidden = false;
    status.textContent = 'Version ' + version + ' · ' + (bytes / 1_000_000).toFixed(1) + ' MB';
  } catch {
    status.textContent = 'The download is temporarily unavailable. Reload this page to try again.';
  }
}

void showLatestRelease();
