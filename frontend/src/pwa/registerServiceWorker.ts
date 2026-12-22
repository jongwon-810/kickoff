type Env = { prod: boolean; navigator: Navigator }

/**
 * 배포 빌드에서만 /sw.js를 등록한다. 개발 서버에서는 등록하지 않아 화면 새로 고침에 끼어들지 않는다.
 * 첫 화면을 늦추지 않도록 페이지를 다 불러온 뒤에 등록하고, 실패해도 앱은 그대로 쓴다.
 */
export function registerServiceWorker(env: Env = { prod: import.meta.env.PROD, navigator }) {
  if (!env.prod || !('serviceWorker' in env.navigator)) {
    return
  }
  const register = () =>
    env.navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('서비스 워커를 등록하지 못했습니다.', error)
    })
  if (document.readyState === 'complete') {
    register()
  } else {
    window.addEventListener('load', register, { once: true })
  }
}
