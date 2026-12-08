import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { session } from '../api/session'
import { server } from './server'

// findBy와 waitFor의 기본 대기(1초)는 느린 CI에서 화면이 뜨기 전에 끝난다. 실패할 때만 오래 기다린다.
configure({ asyncUtilTimeout: 5000 })

// 준비하지 않은 요청은 실패시켜 테스트가 실제 서버에 의존하지 않게 한다.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))

afterEach(() => {
  cleanup()
  server.resetHandlers()
  session.reset()
})

afterAll(() => server.close())
