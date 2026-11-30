import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { refreshSession } from '../api/client'
import { useSession, useSessionUserId } from '../api/useSession'

/** 로그인 상태를 확인하고, 회원이 바뀌면 이전 회원의 조회 결과를 버린다. 그리는 것은 없다. */
export function SessionSync() {
  const status = useSession()
  const userId = useSessionUserId()
  const previousUserId = useRef(userId)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (status === 'loading') {
      // 실패는 로그인 상태에 반영되므로 여기서는 처리할 것이 없다.
      refreshSession().catch(() => {})
    }
  }, [status])

  useEffect(() => {
    const previous = previousUserId.current
    previousUserId.current = userId
    if (previous !== null && previous !== userId) {
      // clear()는 진행 중인 조회를 화면에서 끊어 "확인 중"에 멈추게 하므로 쓰지 않는다.
      void queryClient.resetQueries()
    }
  }, [userId, queryClient])

  return null
}
