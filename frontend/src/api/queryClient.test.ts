import { ApiError } from './error'
import { createQueryClient, shouldRetry } from './queryClient'

describe('shouldRetry', () => {
  it('4xx는 재시도하지 않는다', () => {
    expect(shouldRetry(0, new ApiError('NOT_FOUND', '없음', 404))).toBe(false)
  })

  it('연결 실패와 5xx는 두 번까지 재시도한다', () => {
    const network = new ApiError('NETWORK_ERROR', '연결 실패', null)

    expect(shouldRetry(1, network)).toBe(true)
    expect(shouldRetry(2, network)).toBe(false)
    expect(shouldRetry(0, new ApiError('INTERNAL_ERROR', '오류', 500))).toBe(true)
  })
})

describe('createQueryClient', () => {
  it.each([
    ['4xx', new ApiError('NOT_FOUND', '없음', 404), 1],
    ['연결 실패', new ApiError('NETWORK_ERROR', '연결 실패', null), 3],
  ])('앱의 조회에 재시도 규칙을 적용한다: %s', async (_name, error, expectedCalls) => {
    // 대기 시간만 없앤다. 재시도 여부는 앱 설정 그대로다.
    const client = createQueryClient({ retryDelay: 0 })
    const queryFn = vi.fn().mockRejectedValue(error)

    await expect(client.fetchQuery({ queryKey: ['test'], queryFn })).rejects.toBe(error)

    expect(queryFn).toHaveBeenCalledTimes(expectedCalls)
  })
})
