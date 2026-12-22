import { apiClient } from '../api/client'
import { currentDevice, needsInstallGuide, type DeviceInfo } from './installGuide'

/**
 * 이 기기에서 푸시를 받을 수 있는지(알림 설계 6.3).
 * install: 아이폰에서 홈 화면 추가 전, unsupported: 브라우저가 못 함, unavailable: 서버에 키가 없음,
 * denied: 브라우저에서 거부함, off: 켤 수 있음, on: 받는 중.
 */
export type PushState = 'install' | 'unavailable' | 'unsupported' | 'denied' | 'off' | 'on'

type SubscriptionLike = {
  endpoint: string
  toJSON?: () => { endpoint?: string; keys?: Record<string, string> }
  unsubscribe: () => Promise<boolean>
}

type RegistrationLike = {
  pushManager: {
    getSubscription: () => Promise<SubscriptionLike | null>
    subscribe?: (options: { userVisibleOnly: boolean; applicationServerKey: Uint8Array }) => Promise<SubscriptionLike>
  }
}

/** 브라우저 기능을 모은 것. 테스트가 가짜를 넣는다. */
export type PushEnv = {
  device: DeviceInfo
  serviceWorker?: {
    ready: Promise<RegistrationLike>
    getRegistration: () => Promise<RegistrationLike | undefined>
  }
  hasPushManager: boolean
  notification?: {
    permission: NotificationPermission
    requestPermission: () => Promise<NotificationPermission>
  }
}

export function currentPushEnv(): PushEnv {
  const serviceWorker =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? (navigator.serviceWorker as unknown as PushEnv['serviceWorker'])
      : undefined
  return {
    device: currentDevice(),
    serviceWorker,
    hasPushManager: typeof window !== 'undefined' && 'PushManager' in window,
    notification: typeof Notification !== 'undefined' ? Notification : undefined,
  }
}

/** 서비스 워커는 배포 빌드에서 페이지를 다 불러온 뒤 등록된다. 잠깐 기다려도 없으면 못 쓰는 것으로 본다. */
const READY_TIMEOUT_MS = 3000

async function registration(env: PushEnv): Promise<RegistrationLike | null> {
  if (!env.serviceWorker) return null
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), READY_TIMEOUT_MS))
  return Promise.race([env.serviceWorker.ready, timeout])
}

export async function readPushState(env: PushEnv, publicKey: string | null): Promise<PushState> {
  if (needsInstallGuide(env.device)) return 'install'
  if (!env.serviceWorker || !env.hasPushManager || !env.notification) return 'unsupported'
  if (!publicKey) return 'unavailable'
  if (env.notification.permission === 'denied') return 'denied'
  const reg = await registration(env)
  if (!reg) return 'unsupported'
  return (await reg.pushManager.getSubscription()) ? 'on' : 'off'
}

/** base64url(패딩 있든 없든) → 바이트. */
export function base64UrlToBytes(text: string): Uint8Array {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

/**
 * 알림 받기. 버튼을 누른 그 처리 안에서 불러야 한다(iOS는 사용자가 누를 때만 허용 창을 띄운다).
 * 허용 창을 닫으면 off, 거부하면 denied. 서버 저장에 실패하면 기기 구독도 풀고 오류를 낸다.
 */
export async function enablePush(env: PushEnv, publicKey: string): Promise<PushState> {
  const answer = await env.notification!.requestPermission()
  if (answer === 'denied') return 'denied'
  if (answer !== 'granted') return 'off'
  const reg = await registration(env)
  if (!reg?.pushManager.subscribe) throw new Error('서비스 워커가 없습니다.')
  const subscription = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToBytes(publicKey),
  })
  try {
    await saveSubscription(subscription)
  } catch (error) {
    await subscription.unsubscribe().catch(() => false)
    throw error
  }
  return 'on'
}

function saveSubscription(subscription: SubscriptionLike) {
  const json = subscription.toJSON?.() ?? {}
  return apiClient.post('/push/subscriptions', {
    endpoint: json.endpoint ?? subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh, auth: json.keys?.auth },
  })
}

/**
 * 로그인한 직후: 이 기기가 푸시를 받던 중이면 서버의 구독을 지금 회원으로 옮긴다(알림 설계 7.2). 앞 사람이 로그아웃
 * 없이 세션만 끝난 기기에서도 앞 사람 알림이 오지 않게 한다. 실패해도 로그인은 그대로 둔다.
 */
export async function resubscribeCurrent(env: PushEnv = currentPushEnv()): Promise<void> {
  const subscription = await currentSubscription(env)
  if (subscription) {
    await saveSubscription(subscription).catch(() => undefined)
  }
}

/** 끄기: 서버에서 지운 뒤 기기 구독을 푼다. */
export async function disablePush(env: PushEnv): Promise<void> {
  const reg = await registration(env)
  const subscription = await reg?.pushManager.getSubscription()
  if (!subscription) return
  await apiClient.post('/push/subscriptions/remove', { endpoint: subscription.endpoint })
  await subscription.unsubscribe()
}

/** 이 기기의 구독(기다리지 않는다). 로그아웃할 때 쓴다. */
async function currentSubscription(env: PushEnv): Promise<SubscriptionLike | null> {
  try {
    const reg = await env.serviceWorker?.getRegistration()
    return (await reg?.pushManager.getSubscription()) ?? null
  } catch {
    return null
  }
}

export async function currentEndpoint(env: PushEnv = currentPushEnv()): Promise<string | null> {
  return (await currentSubscription(env))?.endpoint ?? null
}

/** 로그아웃 뒤 기기 구독을 푼다. 실패해도 조용히 넘어간다(서버 구독은 이미 지웠다). */
export async function unsubscribeCurrent(env: PushEnv = currentPushEnv()): Promise<void> {
  await (await currentSubscription(env))?.unsubscribe().catch(() => false)
}
