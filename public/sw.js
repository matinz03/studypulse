self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function safeRelativeUrl(raw) {
  return typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//') && !raw.includes('\\')
    ? raw
    : '/';
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    let text = '';
    try { text = event.data ? event.data.text() : ''; } catch { text = ''; }
    payload = { title: '⏰ StudyPulse', body: String(text || 'Your focus timer is up!').slice(0, 240) };
  }

  const title = String(payload.title || '⏰ Time Is Up!').slice(0, 80);
  const rawUrl = safeRelativeUrl(payload.data && payload.data.url);
  const options = {
    body: String(payload.body || 'Your focus block is complete.').slice(0, 240),
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: String(payload.tag || 'studypulse-timer').slice(0, 64),
    renotify: true,
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 400],
    data: { ...(payload.data && typeof payload.data === 'object' ? payload.data : {}), url: rawUrl },
    actions: [
      { action: 'open', title: 'Log & Claim XP' },
      { action: 'break', title: '5m Break' },
    ],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('message', (event) => {
  if (event.source && typeof event.source.url === 'string' && !event.source.url.startsWith(self.location.origin)) return;
  if (event.data && event.data.type === 'SHOW_LOCAL_NOTIFICATION') {
    const p = event.data.payload && typeof event.data.payload === 'object' ? event.data.payload : {};
    const safeUrl = safeRelativeUrl(p.data && p.data.url);
    event.waitUntil(
      self.registration.showNotification(String(p.title || '⏰ Time Is Up!').slice(0, 80), {
        body: String(p.body || 'Focus session finished!').slice(0, 240),
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag: String(p.tag || 'studypulse-timer').slice(0, 64),
        renotify: true,
        requireInteraction: true,
        vibrate: [250, 100, 250, 100, 400],
        data: { ...(p.data && typeof p.data === 'object' ? p.data : {}), url: safeUrl },
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action;
  const targetData = event.notification.data && typeof event.notification.data === 'object'
    ? event.notification.data
    : { url: '/' };
  const safeUrl = safeRelativeUrl(targetData.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
      for (const client of clientsList) {
        if ('focus' in client && typeof client.url === 'string' && client.url.startsWith(self.location.origin)) {
          client.focus();
          client.postMessage({ type: 'SW_NOTIFICATION_CLICK', action, data: { ...targetData, url: safeUrl } });
          return;
        }
      }
      if (self.clients.openWindow) {
        const suffix = action === 'break' ? '/?startBreak=1' : safeUrl;
        return self.clients.openWindow(suffix);
      }
    })
  );
});
