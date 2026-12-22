import { useState } from 'react'
import {
  currentDevice,
  dismissBanner,
  isBannerDismissed,
  needsInstallGuide,
  type DeviceInfo,
} from '../pwa/installGuide'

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
export function NotificationSection({ device = currentDevice() }: { device?: DeviceInfo }) {
  if (!needsInstallGuide(device)) {
    return null
  }
  return (
    <section className="notification-section" aria-labelledby="notification-title">
      <div className="section-title">
        <h2 id="notification-title">알림</h2>
      </div>
      <div className="profile-card">
        <InstallSteps />
      </div>
    </section>
  )
}
