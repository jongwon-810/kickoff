/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 카카오 개발자 앱의 JavaScript 키. 없으면 지도 없이 목록만 보인다. */
  readonly VITE_KAKAO_MAP_KEY?: string
}
