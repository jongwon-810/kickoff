import { useSyncExternalStore } from 'react'
import { session } from './session'

/** 로그인 상태. 바뀌면 다시 렌더한다. */
export function useSession() {
  return useSyncExternalStore(session.subscribe, session.getStatus)
}

/** 로그인한 회원의 id. 로그인하지 않았으면 null. */
export function useSessionUserId() {
  return useSyncExternalStore(session.subscribe, session.getUserId)
}
