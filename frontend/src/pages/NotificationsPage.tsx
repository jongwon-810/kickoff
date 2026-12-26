import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  formatNotificationTime,
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  useUnreadCount,
  type Notification,
} from '../api/notification'
import { BackHeader } from '../components/BackHeader'
import { LoadError } from '../components/LoadError'

/** 내 알림 목록. 누르면 읽음으로 바꾸고(기다리지 않는다) 그 화면으로 간다. */
export function NotificationsPage() {
  const query = useNotifications()
  const markAllRead = useMarkAllRead()
  // 목록은 최신 20건뿐이라, 그 뒤에 남은 안읽은 알림도 모두 읽음으로 지울 수 있게 개수도 본다.
  const { data: unreadCount = 0 } = useUnreadCount({ enabled: true })
  const items = query.data?.items ?? []
  const hasUnread = unreadCount > 0 || items.some((item) => !item.read)

  return (
    <>
      <BackHeader
        to="/"
        label="뒤로"
        title="알림"
        action={
          <button
            type="button"
            className="text-button"
            disabled={!hasUnread || markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            모두 읽음
          </button>
        }
      />
      <div className="page-body">
        {query.isError ? (
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        ) : query.isPending ? (
          <p>불러오는 중…</p>
        ) : items.length === 0 ? (
          <p className="notification-empty">아직 알림이 없어요</p>
        ) : (
          <NotificationList items={items} />
        )}
      </div>
    </>
  )
}

function NotificationList({ items }: { items: Notification[] }) {
  const markRead = useMarkRead()
  const navigate = useNavigate()
  const [now] = useState(() => new Date())

  return (
    <ul className="notification-list" aria-label="알림 목록">
      {items.map((item) => {
        // 스코어 알림은 둘째 줄이 "우리 팀 2 : 3 상대 팀"이다. 나머지는 한 줄이다.
        const [text, score] = item.message.split('\n')
        return (
          <li key={item.id}>
            <Link
              to={item.link}
              className={item.read ? 'notification-item' : 'notification-item unread'}
              onClick={(event) => {
                event.preventDefault()
                if (!item.read) {
                  markRead.mutate(item.id)
                }
                navigate(item.link)
              }}
            >
              {!item.read && <span className="notification-dot" aria-hidden="true" />}
              <span className="notification-message">{text}</span>
              <time className="notification-time" dateTime={item.createdAt}>
                {formatNotificationTime(item.createdAt, now)}
              </time>
              {/* 점수가 줄 끝에서 갈라지지 않도록 " : "의 공백을 줄바꿈 없는 공백으로 바꾼다. */}
              {score && <span className="notification-score">{score.replace(' : ', '\u00a0:\u00a0')}</span>}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
