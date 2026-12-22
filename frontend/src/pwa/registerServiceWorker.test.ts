import { registerServiceWorker } from './registerServiceWorker'

function fakeNavigator() {
  const register = vi.fn().mockResolvedValue({})
  return { register, navigator: { serviceWorker: { register } } as unknown as Navigator }
}

test('배포 빌드에서 /sw.js를 등록한다', () => {
  const { register, navigator } = fakeNavigator()
  registerServiceWorker({ prod: true, navigator })
  window.dispatchEvent(new Event('load'))
  expect(register).toHaveBeenCalledTimes(1)
  expect(register).toHaveBeenCalledWith('/sw.js')
})

test('개발 중에는 등록하지 않는다', () => {
  const { register, navigator } = fakeNavigator()
  registerServiceWorker({ prod: false, navigator })
  window.dispatchEvent(new Event('load'))
  expect(register).not.toHaveBeenCalled()
})

test('서비스 워커를 지원하지 않는 브라우저에서는 아무 일도 하지 않는다', () => {
  expect(() => {
    registerServiceWorker({ prod: true, navigator: {} as Navigator })
    window.dispatchEvent(new Event('load'))
  }).not.toThrow()
})
