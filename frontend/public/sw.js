// 킥오프 서비스 워커: 푸시를 받아 알림을 띄우고, 누르면 앱 안 화면을 연다.
// 캐시하지 않는다(알림 설계 2장). 그래서 fetch 처리기가 없고, 화면은 늘 서버에서 새로 받는다.
// 테스트가 가짜 self를 넘기므로 전역 clients·registration 대신 self.clients·self.registration을 쓴다.

const DEFAULT_BODY = '새 알림이 있어요'

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

/**
 * 앱 안 경로만 쓰고, 나머지는 첫 화면으로 바꾼다. 문자열 앞부분만 보면 '/\evil.com'이나 탭이 든 주소가
 * 빠져나가므로(주소 해석기가 \를 /로 읽고 탭을 지운다) 실제로 해석한 출처를 비교한다.
 */
function safePath(url) {
  if (typeof url !== 'string' || !url.startsWith('/')) {
    return '/'
  }
  try {
    const parsed = new URL(url, self.location.origin)
    return parsed.origin === self.location.origin ? parsed.pathname + parsed.search + parsed.hash : '/'
  } catch {
    return '/'
  }
}

/** 푸시 데이터는 { title?, body, url } JSON이다(N-3 서버가 보낸다). 없거나 깨져 있으면 기본 알림. */
function readPush(data) {
  try {
    const payload = data ? data.json() : null
    if (payload && typeof payload.body === 'string' && payload.body) {
      return { title: payload.title || '킥오프', body: payload.body, url: safePath(payload.url) }
    }
  } catch {
    // JSON이 아니면 기본 알림을 띄운다.
  }
  return { title: '킥오프', body: DEFAULT_BODY, url: '/' }
}

/** 열린 킥오프 화면에 푸시가 왔다고 알려 알림 개수·목록을 바로 다시 읽게 한다. */
function tellOpenWindows() {
  return Promise.resolve(self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .then((windows) => (windows || []).forEach((win) => win.postMessage({ type: 'notification' })))
    .catch(() => undefined)
}

self.addEventListener('push', (event) => {
  const { title, body, url } = readPush(event.data)
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        icon: '/icons/icon-192.png',
        data: { url },
      }),
      tellOpenWindows(),
    ]),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = safePath(event.notification.data && event.notification.data.url)
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((win) => win.url.startsWith(self.location.origin))
      if (!open) {
        return self.clients.openWindow(url)
      }
      // 알림을 누른 직후에만 창을 앞으로 가져올 수 있으므로 먼저 focus한다. 서비스 워커가 제어하지 않는 창은
      // navigate가 거부되거나 null을 돌려주는데, 그때는 새 창으로 연다.
      return open
        .focus()
        .then((focused) => (focused || open).navigate(url))
        .then((navigated) => navigated || self.clients.openWindow(url))
        .catch(() => self.clients.openWindow(url))
    }),
  )
})
