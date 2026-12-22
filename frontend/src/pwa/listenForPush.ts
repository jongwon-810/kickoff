import type { QueryClient } from '@tanstack/react-query'
import { notificationKeys } from '../api/notification'

type Container = Pick<ServiceWorkerContainer, 'addEventListener' | 'removeEventListener'>

/** 서비스 워커가 "푸시가 왔다"고 알리면 알림 개수·목록을 다시 읽는다(알림 설계 6.2). 해제 함수를 돌려준다. */
export function listenForPush(queryClient: QueryClient, container: Container): () => void {
  const onMessage = (event: Event) => {
    const data = (event as MessageEvent).data as { type?: string } | null
    if (data?.type === 'notification') {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
    }
  }
  container.addEventListener('message', onMessage)
  return () => container.removeEventListener('message', onMessage)
}
