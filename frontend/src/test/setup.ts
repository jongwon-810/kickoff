import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { session } from '../api/session'
import { server } from './server'

// 준비하지 않은 요청은 실패시켜 테스트가 실제 서버에 의존하지 않게 한다.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))

afterEach(() => {
  cleanup()
  server.resetHandlers()
  session.reset()
})

afterAll(() => server.close())
