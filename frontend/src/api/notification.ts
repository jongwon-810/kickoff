import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './client'
import type { Paged } from './stadium'
import { useSessionUserId } from './useSession'

/** 알림 한 건. 문구와 링크는 서버가 만들 때 완성한다. */
export type Notification = {
  id: number
  type: string
  message: string
  /** 눌렀을 때 갈 앱 안 경로. */
  link: string
  read: boolean
  /** UTC ISO 시각. */
  createdAt: string
}

/** 회원이 바뀌면 남의 알림이 보이지 않도록 키에 회원 id를 넣는다. */
export const notificationKeys = {
  all: ['notifications'] as const,
  list: (userId: string | null) => ['notifications', 'list', userId] as const,
  unread: (userId: string | null) => ['notifications', 'unread', userId] as const,
}

/** 안읽은 개수. 화면이 보이는 동안 1분마다, 앱으로 돌아올 때 다시 가져온다. */
export function useUnreadCount({ enabled }: { enabled: boolean }) {
  const userId = useSessionUserId()
  return useQuery({
    queryKey: notificationKeys.unread(userId),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ count: number }>('/notifications/unread-count', { signal })
      return response.data.count
    },
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })
}

/** 최신 20건. */
export function useNotifications() {
  const userId = useSessionUserId()
  return useQuery({
    queryKey: notificationKeys.list(userId),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Paged<Notification>>('/notifications', {
        params: { page: 0, size: 20 },
        signal,
      })
      return response.data
    },
  })
}

export function useMarkRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await apiClient.post(`/notifications/${id}/read`)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  })
}

export function useMarkAllRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      await apiClient.post('/notifications/read-all')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  })
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** 한국 시간(UTC+9). */
const KST_OFFSET = 9 * HOUR

/** "방금", "5분 전", "3시간 전", 하루가 지나면 한국 시간 날짜 "12/20". */
export function formatNotificationTime(createdAt: string, now: Date): string {
  const at = new Date(createdAt).getTime()
  const elapsed = now.getTime() - at
  if (elapsed < MINUTE) return '방금'
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}분 전`
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}시간 전`
  const kst = new Date(at + KST_OFFSET)
  return `${kst.getUTCMonth() + 1}/${kst.getUTCDate()}`
}
