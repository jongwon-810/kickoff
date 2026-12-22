/** 홈 화면 추가 안내를 정하는 데 필요한 기기 정보. 테스트는 값을 직접 넘긴다. */
export type DeviceInfo = { userAgent: string; maxTouchPoints: number; standalone: boolean }

const DISMISSED_KEY = 'kickoff.installBannerDismissed'

/**
 * iOS(아이폰·아이패드)에서 홈 화면에서 연 상태가 아니면 안내한다. iOS는 홈 화면에 추가해야 푸시를 받는다.
 * iPadOS 사파리는 맥으로 자신을 소개하므로, 맥이면서 터치가 되면 아이패드로 본다.
 */
export function needsInstallGuide({ userAgent, maxTouchPoints, standalone }: DeviceInfo) {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  return ios && !standalone
}

export function currentDevice(): DeviceInfo {
  // jsdom에는 matchMedia가 없다. 없으면 홈 화면에서 연 상태가 아니라고 본다.
  const standaloneDisplay = window.matchMedia?.('(display-mode: standalone)').matches ?? false
  // 아이폰 사파리는 홈 화면에서 열었는지를 navigator.standalone으로도 알려 준다.
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone: standaloneDisplay || iosStandalone,
  }
}

/** 사파리 개인정보 보호 모드처럼 저장소가 막히면 닫지 않은 것으로 본다(띠가 다시 보일 수 있다). */
export function isBannerDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissBanner() {
  try {
    localStorage.setItem(DISMISSED_KEY, '1')
  } catch {
    // 기억하지 못해도 지금 화면에서는 닫힌다.
  }
}
