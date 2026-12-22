import { useEffect, useState } from 'react'
import { usePushPublicKey } from '../api/push'
import {
  currentDevice,
  dismissBanner,
  isBannerDismissed,
  needsInstallGuide,
  type DeviceInfo,
} from '../pwa/installGuide'
import { currentPushEnv, disablePush, enablePush, readPushState, type PushEnv, type PushState } from '../pwa/push'

/** 아이폰에서 홈 화면에 추가하는 방법. 띠와 내 정보 칸이 같이 쓴다. */
function InstallSteps() {
  return (
    <div className="install-steps">
      <span className="install-icon" aria-hidden="true">
        📲
      </span>
      <div>
        <p className="install-title">홈 화면에 추가하면 경기·신청 알림을 받을 수 있어요</p>
        <p className="install-how">[공유] → [홈 화면에 추가]</p>
      </div>
    </div>
  )
}

/** 홈 위쪽의 닫을 수 있는 안내 띠. iOS에서 홈 화면에 추가하기 전에만, 닫기 전까지 보인다. */
export function InstallBanner({ device = currentDevice() }: { device?: DeviceInfo }) {
  const [dismissed, setDismissed] = useState(() => isBannerDismissed())
  if (dismissed || !needsInstallGuide(device)) {
    return null
  }

  function close() {
    dismissBanner()
    setDismissed(true)
  }

  return (
    <section className="install-banner" aria-label="홈 화면에 추가 안내">
      <InstallSteps />
      <button type="button" className="install-close" aria-label="안내 닫기" onClick={close}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </section>
  )
}

/** 내 정보의 "알림" 칸. 지금은 iOS 설치 안내만 있고, N-3에서 "알림 받기"가 이 자리에 들어간다. */
/** 내 정보의 "알림" 칸. 이 기기의 푸시 상태에 따라 안내나 켜기·끄기를 보인다(알림 설계 6.3). */
export function NotificationSection({ env: given }: { env?: PushEnv }) {
  // 기기 기능은 화면이 떠 있는 동안 바뀌지 않으므로 처음 한 번만 읽는다.
  const [env] = useState(() => given ?? currentPushEnv())
  const publicKey = usePushPublicKey()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const keyReady = publicKey.isSuccess || publicKey.isError
  const key = publicKey.data ?? null
  useEffect(() => {
    if (!keyReady) return
    let active = true
    readPushState(env, key).then((next) => active && setState(next), () => active && setState('unsupported'))
    return () => {
      active = false
    }
  }, [env, keyReady, key])

  if (!state) return null

  async function run(action: () => Promise<PushState>) {
    setBusy(true)
    setFailed(false)
    try {
      setState(await action())
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="notification-section" aria-labelledby="notification-title">
      <div className="section-title">
        <h2 id="notification-title">알림</h2>
      </div>
      <div className="profile-card">
        {state === 'install' && <InstallSteps />}
        {state === 'unavailable' && <p className="push-note">지금은 알림을 켤 수 없어요. 알림 목록에서 확인해 주세요</p>}
        {state === 'unsupported' && (
          <p className="push-note">이 브라우저는 알림을 지원하지 않아요. 알림 목록에서 확인해 주세요</p>
        )}
        {state === 'denied' && <p className="push-note">브라우저 설정에서 알림을 허용해 주세요</p>}
        {state === 'off' && (
          <button
            type="button"
            className="push-button"
            disabled={busy}
            onClick={() => run(() => enablePush(env, key!))}
          >
            알림 받기
          </button>
        )}
        {state === 'on' && (
          <div className="push-on">
            <p className="push-note">이 기기에서 알림을 받고 있어요</p>
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await disablePush(env)
                  return 'off'
                })
              }
            >
              끄기
            </button>
          </div>
        )}
        {failed && (
          <p role="alert" className="alert">
            알림을 켜지 못했어요. 다시 시도해 주세요
          </p>
        )}
      </div>
    </section>
  )
}
