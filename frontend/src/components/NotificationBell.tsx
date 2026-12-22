import { Link } from 'react-router'
import { useUnreadCount } from '../api/notification'
import { useSession } from '../api/useSession'

/** 모집 탭 머리의 종 버튼. 로그인했을 때만 보이고, 안읽은 개수를 배지로 보인다(9 넘으면 9+). */
export function NotificationBell() {
  const authenticated = useSession() === 'authenticated'
  const { data: count = 0 } = useUnreadCount({ enabled: authenticated })
  if (!authenticated) {
    return null
  }
  const label = count > 0 ? `알림 ${count}개 안읽음` : '알림'

  return (
    <Link to="/notifications" className="bell-button" aria-label={label}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 && (
        <span className="bell-badge" aria-hidden="true">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}
