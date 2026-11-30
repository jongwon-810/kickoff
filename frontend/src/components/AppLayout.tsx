import { NavLink, Outlet } from 'react-router'
import { SessionSync } from './SessionSync'

const MENU = [
  { to: '/', label: '모집' },
  { to: '/requests', label: '신청' },
  { to: '/games', label: '경기' },
  { to: '/me', label: '내 정보' },
]

/** 모든 화면에 공통인 본문 영역과 하단 메뉴. */
export function AppLayout() {
  return (
    <div className="app">
      <SessionSync />
      <main>
        <Outlet />
      </main>
      <nav className="bottom-nav" aria-label="주 메뉴">
        {MENU.map(({ to, label }) => (
          <NavLink key={to} to={to} end={to === '/'}>
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
