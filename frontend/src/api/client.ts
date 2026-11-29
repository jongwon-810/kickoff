import axios, { type AxiosResponse } from 'axios'
import { ApiError } from './error'

/** 서버 요청은 모두 이 인스턴스를 쓴다. 실패는 ApiError로 바뀌고, 취소는 그대로 전달된다. */
export const apiClient = axios.create({
  baseURL: '/api/v1',
  timeout: 10_000,
})

apiClient.interceptors.response.use(
  (response) => {
    // 프록시 설정이 빠지면 API 대신 index.html이 200으로 올 수 있다.
    if (isHtml(response)) {
      throw ApiError.unknown(response.status)
    }
    return response
  },
  (error: unknown) => {
    if (!axios.isAxiosError(error) || axios.isCancel(error)) {
      throw error
    }
    throw toApiError(error.response)
  },
)

function toApiError(response: AxiosResponse | undefined): ApiError {
  if (!response) {
    return ApiError.network()
  }
  const body: unknown = response.data
  if (isErrorBody(body)) {
    return new ApiError(body.code, body.message, response.status)
  }
  return ApiError.unknown(response.status)
}

function isErrorBody(body: unknown): body is { code: string; message: string } {
  return (
    typeof body === 'object' &&
    body !== null &&
    'code' in body &&
    typeof body.code === 'string' &&
    'message' in body &&
    typeof body.message === 'string'
  )
}

function isHtml(response: AxiosResponse) {
  return String(response.headers['content-type'] ?? '').includes('text/html')
}
