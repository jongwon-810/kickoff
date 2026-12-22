import { QueryClient } from '@tanstack/react-query'
import { listenForPush } from './listenForPush'

function fakeContainer() {
  const target = new EventTarget()
  const send = (data: unknown) => target.dispatchEvent(new MessageEvent('message', { data }))
  return { container: target as unknown as Pick<ServiceWorkerContainer, 'addEventListener' | 'removeEventListener'>, send }
}

test('푸시가 왔다는 메시지를 받으면 알림 개수와 목록을 다시 읽는다', () => {
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const { container, send } = fakeContainer()
  listenForPush(queryClient, container)

  send({ type: 'notification' })

  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['notifications'] })
})

test('다른 메시지는 무시하고, 해제하면 더 듣지 않는다', () => {
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const { container, send } = fakeContainer()
  const stop = listenForPush(queryClient, container)

  send({ type: 'other' })
  send(null)
  stop()
  send({ type: 'notification' })

  expect(invalidate).not.toHaveBeenCalled()
})
