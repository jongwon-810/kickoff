import type { ReactNode } from 'react'

export type NavIconName = 'home' | 'requests' | 'games' | 'teams' | 'me'

const SHAPES: Record<NavIconName, ReactNode> = {
  home: <path d="M4 11l8-7 8 7v9H4z" />,
  requests: (
    <>
      <path d="M21 4L3 11l7 3 3 7z" />
      <path d="M10 14l11-10" />
    </>
  ),
  games: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4" />
    </>
  ),
  teams: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />,
  me: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20c1-4 4-5 7-5s6 1 7 5" />
    </>
  ),
}

/** 하단 메뉴의 아이콘. 글자가 함께 있는 장식이라 읽어 주지 않는다. 선 두께는 index.css가 정한다. */
export function NavIcon({ name }: { name: NavIconName }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name]}
    </svg>
  )
}
