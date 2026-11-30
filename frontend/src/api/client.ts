import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { ApiError } from './error'
import { session } from './session'

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    /** 보낼 때의 토큰과 회원. 401을 받았을 때 다시 보내도 되는지 판단한다. */
    sentWith?: { token: string | null; userId: string | null }
    retried?: boolean
  }
}

/** 서버 요청은 모두 이 인스턴스를 쓴다. 실패는 ApiError로 바뀌고, 취소는 그대로 전달된다. */
export const apiClient = axios.create({
  baseURL: '/api/v1',
  timeout: 10_000,
})

apiClient.interceptors.request.use((config) => {
  if (!isAuthRequest(config)) {
    const token = session.getToken()
    config.sentWith = { token, userId: session.getUserId() }
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`)
    }
  }
  return config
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
    const apiError = toApiError(error.response)
    const { config } = error
    if (apiError.status !== 401 || !config || config.retried || isAuthRequest(config)) {
      throw apiError
    }
    return retryUnauthorized(config, apiError)
  },
)

let queue: Promise<unknown> = Promise.resolve()

/** 쿠키를 바꾸는 작업(재발급, 로그인, 로그아웃)을 한 번에 하나씩 실행한다. */
export function withAuthLock<T>(task: () => Promise<T>): Promise<T> {
  // Web Locks는 다른 탭과도 순서를 맞춘다. 지원하지 않으면 이 탭 안에서만 맞춘다.
  if (navigator.locks) {
    return navigator.locks.request('auth-reissue', task) as Promise<T>
  }
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}

let refreshing: Promise<void> | null = null

/** Refresh 쿠키로 Access 토큰을 다시 받는다. 진행 중이면 그 결과를 함께 기다린다. */
export function refreshSession(): Promise<void> {
  refreshing ??= withAuthLock(reissue).finally(() => {
    refreshing = null
  })
  return refreshing
}

async function reissue() {
  try {
    const response = await apiClient.post<{ accessToken: string }>('/auth/reissue')
    session.start(response.data.accessToken)
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      session.end()
    } else if (session.getStatus() === 'loading') {
      // 서버 장애는 로그아웃이 아니다. 로그인한 상태였다면 그대로 둔다.
      session.unreachable()
    }
    throw error
  }
}

/** 401을 받은 요청을 한 번만 다시 보낸다. 다른 회원의 토큰으로는 보내지 않는다. */
async function retryUnauthorized(config: InternalAxiosRequestConfig, unauthorized: ApiError) {
  const sent = config.sentWith
  if (!sent || !isSameMember(sent)) {
    throw unauthorized
  }
  // 토큰이 이미 바뀌었으면 다시 받을 필요가 없다.
  if (sent.token === session.getToken()) {
    try {
      await refreshSession()
    } catch (error) {
      throw error instanceof ApiError && error.status === null ? error : unauthorized
    }
    if (!isSameMember(sent)) {
      throw unauthorized
    }
  }
  config.retried = true
  return apiClient.request(config)
}

/** 토큰 없이 보낸 요청은 비교할 회원이 없다. */
function isSameMember(sent: NonNullable<InternalAxiosRequestConfig['sentWith']>) {
  return sent.token === null || (session.getToken() !== null && session.getUserId() === sent.userId)
}

function isAuthRequest(config: InternalAxiosRequestConfig) {
  return config.url?.startsWith('/auth/') ?? false
}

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
