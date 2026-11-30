/** loading: 확인 중, unreachable: 서버에 닿지 않아 로그인 여부를 확인하지 못함. */
export type SessionStatus = 'loading' | 'authenticated' | 'anonymous' | 'unreachable'

let status: SessionStatus = 'loading'
let token: string | null = null
const listeners = new Set<() => void>()

function change(nextStatus: SessionStatus, nextToken: string | null = null) {
  status = nextStatus
  token = nextToken
  listeners.forEach((listener) => listener())
}

/**
 * 로그인 상태와 Access 토큰. 토큰은 이 모듈의 메모리에만 둔다.
 * 새로고침하면 사라지고, Refresh 쿠키로 다시 받는다.
 */
export const session = {
  getStatus: () => status,
  getToken: () => token,
  getUserId: () => (token === null ? null : readSubject(token)),
  start: (accessToken: string) => change('authenticated', accessToken),
  end: () => change('anonymous'),
  unreachable: () => change('unreachable'),
  reset: () => change('loading'),
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

/** JWT 본문의 sub(회원 id). 회원이 바뀌었는지 비교하는 데만 쓴다. 서명은 서버가 확인한다. */
function readSubject(accessToken: string): string | null {
  try {
    const body = accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { sub } = JSON.parse(atob(body)) as { sub?: unknown }
    return typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
}
