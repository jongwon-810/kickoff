import { NavLink, Outlet, useMatches } from 'react-router'
import { NavIcon, type NavIconName } from './NavIcon'
import { SessionSync } from './SessionSync'

const MENU: { to: string; label: string; icon: NavIconName }[] = [
  { to: '/', label: '모집', icon: 'home' },
  { to: '/requests', label: '신청', icon: 'requests' },
  { to: '/games', label: '경기', icon: 'games' },
  { to: '/teams', label: '팀', icon: 'teams' },
  { to: '/me', label: '내 정보', icon: 'me' },
]

/** 모든 화면에 공통인 본문 영역과 하단 메뉴. 라우트의 handle.hideNav가 참이면 메뉴를 그리지 않는다. */
export function AppLayout() {
  const hideNav = useMatches().some(
    (match) => (match.handle as { hideNav?: boolean } | undefined)?.hideNav,
  )

  return (
    <div className={hideNav ? 'app app-without-nav' : 'app'}>
      <SessionSync />
      <main>
        <Outlet />
      </main>
      {!hideNav && (
        <nav className="bottom-nav" aria-label="주 메뉴">
          {MENU.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <span className="nav-icon">
                <NavIcon name={icon} />
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
