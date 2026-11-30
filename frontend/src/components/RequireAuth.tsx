import { Navigate, Outlet, useLocation } from 'react-router'
import { session } from '../api/session'
import { useSession } from '../api/useSession'

/** 로그인해야 볼 수 있는 화면을 감싼다. */
export function RequireAuth() {
  const status = useSession()
  const location = useLocation()

  if (status === 'loading') {
    return <p className="page-body">로그인 확인 중…</p>
  }
  if (status === 'unreachable') {
    return (
      <div className="page-body">
        <p role="alert" className="alert">
          로그인 상태를 확인하지 못했습니다.
        </p>
        {/* loading으로 되돌리면 SessionSync가 다시 확인한다. */}
        <button type="button" onClick={session.reset}>
          다시 시도
        </button>
      </div>
    )
  }
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  return <Outlet />
}
