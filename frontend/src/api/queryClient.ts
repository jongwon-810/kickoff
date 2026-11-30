import { QueryClient, type DefaultOptions } from '@tanstack/react-query'
import { ApiError } from './error'

const MAX_RETRIES = 2

/** 4xx는 다시 보내도 같은 결과라 재시도하지 않는다. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status !== null && error.status >= 400 && error.status < 500) {
    return false
  }
  return failureCount < MAX_RETRIES
}

export function createQueryClient(overrides: DefaultOptions['queries'] = {}): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // 'always': 오프라인이어도 요청을 보내 실패를 알린다. 기본값은 대기 상태로 멈춘다.
      queries: { retry: shouldRetry, networkMode: 'always', ...overrides },
      mutations: { networkMode: 'always' },
    },
  })
}
