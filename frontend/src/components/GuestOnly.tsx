import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '../api/useSession'

/** 가입·로그인 화면을 감싼다. 로그인에 성공한 뒤의 이동도 여기서 한다. */
export function GuestOnly() {
  const status = useSession()
  const location = useLocation()

  if (status === 'authenticated') {
    return <Navigate to={returnPath(location.state)} replace />
  }
  return <Outlet />
}

/** 로그인 뒤에 갈 곳. 앱 밖의 주소가 될 수 있는 값은 쓰지 않는다. */
function returnPath(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from
  // 브라우저는 \를 /로 읽고 탭·줄바꿈을 지워서, "/\evil"도 다른 사이트가 될 수 있다.
  const isInternal =
    typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !/[\\\t\r\n]/.test(from)
  return isInternal ? from : '/'
}
