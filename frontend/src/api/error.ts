/** API 호출이 실패했을 때의 공통 에러. message는 화면에 그대로 보여줄 수 있다. */
export class ApiError extends Error {
  readonly code: string
  /** HTTP 상태. 응답을 받지 못했으면 null. */
  readonly status: number | null

  constructor(code: string, message: string, status: number | null) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
  }

  static network() {
    return new ApiError('NETWORK_ERROR', '서버에 연결할 수 없습니다.', null)
  }

  static unknown(status: number) {
    return new ApiError(
      'UNKNOWN_ERROR',
      '서버 응답을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.',
      status,
    )
  }
}
