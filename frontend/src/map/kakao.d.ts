/**
 * 카카오맵 JS SDK 중 이 앱이 쓰는 부분의 타입. SDK는 npm 패키지가 아니라 스크립트로 불러오므로 직접 선언한다.
 * 쓰는 메서드가 늘면 여기에 더한다.
 */
export interface KakaoLatLng {
  getLat(): number
  getLng(): number
}

export interface KakaoLatLngBounds {
  extend(point: KakaoLatLng): void
}

export interface KakaoMap {
  setCenter(point: KakaoLatLng): void
  setLevel(level: number): void
  setBounds(bounds: KakaoLatLngBounds): void
  panTo(point: KakaoLatLng): void
  relayout(): void
}

export interface KakaoCustomOverlay {
  setMap(map: KakaoMap | null): void
  setZIndex(zIndex: number): void
}

export interface KakaoMaps {
  /** autoload=false로 불러왔을 때 SDK 준비를 마치고 콜백을 부른다. */
  load(callback: () => void): void
  Map: new (container: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMap
  LatLng: new (lat: number, lng: number) => KakaoLatLng
  LatLngBounds: new () => KakaoLatLngBounds
  CustomOverlay: new (options: {
    position: KakaoLatLng
    content: HTMLElement
    xAnchor?: number
    yAnchor?: number
    zIndex?: number
  }) => KakaoCustomOverlay
}

declare global {
  interface Window {
    kakao?: { maps: KakaoMaps }
  }
}
