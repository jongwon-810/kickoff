import { delay, http, HttpResponse } from 'msw'
import { onTestFinished, vi } from 'vitest'
import { gate } from '../test/gate'
import { server } from '../test/server'
import { fakeToken } from '../test/token'
import { apiClient, refreshSession, withAuthLock } from './client'
import { session } from './session'

const TARGET = '*/api/v1/test'
const REISSUE = '*/api/v1/auth/reissue'

const OLD = fakeToken('1', 'old')
const NEW = fakeToken('1', 'new')
const OTHER = fakeToken('2')

const unauthorized = () =>
  HttpResponse.json({ code: 'UNAUTHORIZED', message: '로그인이 필요합니다.' }, { status: 401 })
const issued = (accessToken: string) => HttpResponse.json({ accessToken, expiresIn: 1800 })

/** valid 토큰만 통과시키는 API. 받은 Authorization 헤더를 차례로 모은다. */
function protectedApi(valid: string, beforeRespond: () => void = () => {}) {
  const headers: (string | null)[] = []
  server.use(
    http.get(TARGET, ({ request }) => {
      const header = request.headers.get('Authorization')
      headers.push(header)
      beforeRespond()
      return header === `Bearer ${valid}` ? HttpResponse.json({ ok: true }) : unauthorized()
    }),
  )
  return headers
}

function reissueApi(respond: () => Response) {
  const calls = { count: 0 }
  server.use(
    http.post(REISSUE, async () => {
      calls.count += 1
      await delay(20)
      return respond()
    }),
  )
  return calls
}

describe('토큰 붙이기', () => {
  it('토큰이_있으면_헤더를_붙인다', async () => {
    session.start(OLD)
    const headers = protectedApi(OLD)

    await apiClient.get('/test')

    expect(headers).toEqual([`Bearer ${OLD}`])
  })

  it('auth_요청에는_붙이지_않고_401이어도_재발급하지_않는다', async () => {
    session.start(OLD)
    const reissue = reissueApi(() => issued(NEW))
    let header: string | null = 'unset'
    server.use(
      http.post('*/api/v1/auth/login', ({ request }) => {
        header = request.headers.get('Authorization')
        return unauthorized()
      }),
    )

    await expect(apiClient.post('/auth/login', {})).rejects.toMatchObject({ status: 401 })

    expect(header).toBeNull()
    expect(reissue.count).toBe(0)
  })

  it('토큰에서_회원_id를_읽는다', () => {
    session.start(fakeToken('7'))
    expect(session.getUserId()).toBe('7')

    session.start('not-a-token')
    expect(session.getUserId()).toBeNull()

    session.end()
    expect(session.getUserId()).toBeNull()
  })
})

describe('401 처리', () => {
  it('401이면_재발급하고_새_토큰으로_다시_보낸다', async () => {
    session.start(OLD)
    const headers = protectedApi(NEW)
    reissueApi(() => issued(NEW))

    const response = await apiClient.get('/test')

    expect(response.data).toEqual({ ok: true })
    expect(headers).toEqual([`Bearer ${OLD}`, `Bearer ${NEW}`])
  })

  it('동시에_401이_나도_재발급은_한_번', async () => {
    session.start(OLD)
    protectedApi(NEW)
    const reissue = reissueApi(() => issued(NEW))

    const responses = await Promise.all([1, 2, 3].map(() => apiClient.get('/test')))

    expect(responses.map((response) => response.status)).toEqual([200, 200, 200])
    expect(reissue.count).toBe(1)
  })

  it('다시_보낸_요청이_또_401이면_그대로_실패', async () => {
    session.start(OLD)
    const headers = protectedApi('never')
    const reissue = reissueApi(() => issued(NEW))

    await expect(apiClient.get('/test')).rejects.toMatchObject({ status: 401 })

    expect(headers).toHaveLength(2)
    expect(reissue.count).toBe(1)
  })

  it('재발급이_401이면_세션을_끝낸다', async () => {
    session.start(OLD)
    protectedApi(NEW)
    reissueApi(unauthorized)

    await expect(apiClient.get('/test')).rejects.toMatchObject({ code: 'UNAUTHORIZED', status: 401 })

    expect(session.getStatus()).toBe('anonymous')
  })

  it('재발급_연결_실패는_로그아웃이_아니다', async () => {
    session.start(OLD)
    protectedApi(NEW)
    reissueApi(() => HttpResponse.error())

    await expect(apiClient.get('/test')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })

    expect(session.getStatus()).toBe('authenticated')
    expect(session.getToken()).toBe(OLD)
  })

  it('확인_중_재발급이_서버_오류면_unreachable', async () => {
    reissueApi(() => new HttpResponse(null, { status: 502 }))

    await expect(refreshSession()).rejects.toMatchObject({ status: 502 })

    expect(session.getStatus()).toBe('unreachable')
  })

  it('확인_중에_보낸_요청은_재발급_후_다시_보낸다', async () => {
    const headers = protectedApi(NEW)
    reissueApi(() => issued(NEW))

    await apiClient.get('/test')

    expect(headers).toEqual([null, `Bearer ${NEW}`])
  })

  it('같은_회원의_토큰이_이미_바뀌었으면_재발급_없이_다시_보낸다', async () => {
    session.start(OLD)
    const headers = protectedApi(NEW, () => session.start(NEW))
    const reissue = reissueApi(() => issued(NEW))

    await apiClient.get('/test')

    expect(headers).toEqual([`Bearer ${OLD}`, `Bearer ${NEW}`])
    expect(reissue.count).toBe(0)
  })

  it('보낸_뒤_회원이_바뀌었으면_다시_보내지_않는다', async () => {
    session.start(OLD)
    const headers = protectedApi(OTHER, () => session.start(OTHER))
    const reissue = reissueApi(() => issued(OTHER))

    await expect(apiClient.get('/test')).rejects.toMatchObject({ status: 401 })

    expect(headers).toHaveLength(1)
    expect(reissue.count).toBe(0)
  })

  it('재발급_결과가_다른_회원이면_다시_보내지_않는다', async () => {
    session.start(OLD)
    const headers = protectedApi(OTHER)
    reissueApi(() => issued(OTHER))

    await expect(apiClient.get('/test')).rejects.toMatchObject({ status: 401 })

    expect(headers).toHaveLength(1)
    expect(session.getStatus()).toBe('authenticated')
    expect(session.getUserId()).toBe('2')
  })

  it('로그아웃된_뒤의_401은_다시_보내지_않는다', async () => {
    session.start(OLD)
    const headers = protectedApi(NEW, () => session.end())
    const reissue = reissueApi(() => issued(NEW))

    await expect(apiClient.get('/test')).rejects.toMatchObject({ status: 401 })

    expect(headers).toHaveLength(1)
    expect(reissue.count).toBe(0)
  })
})

describe('인증 요청 순서', () => {
  /** 테스트가 열어 줄 때까지 응답하지 않는 재발급. */
  function slowReissue(respond: () => Response) {
    const reply = gate()
    server.use(
      http.post(REISSUE, async () => {
        await reply.opened
        return respond()
      }),
    )
    return reply
  }

  it('늦은_재발급_401은_뒤이은_로그인을_덮지_않는다', async () => {
    const reply = slowReissue(unauthorized)
    const refresh = refreshSession().catch(() => {})
    const login = withAuthLock(async () => session.start(NEW))

    reply.open()
    await Promise.all([refresh, login])

    expect(session.getStatus()).toBe('authenticated')
  })

  it('늦은_재발급_성공은_뒤이은_로그아웃을_덮지_않는다', async () => {
    const reply = slowReissue(() => issued(NEW))
    const refresh = refreshSession()
    const logout = withAuthLock(async () => session.end())

    reply.open()
    await Promise.all([refresh, logout])

    expect(session.getStatus()).toBe('anonymous')
  })

  it('앞_작업이_실패해도_다음_작업은_실행한다', async () => {
    const failed = withAuthLock(() => Promise.reject(new Error('실패')))
    const next = withAuthLock(async () => '실행됨')

    await expect(failed).rejects.toThrow('실패')
    await expect(next).resolves.toBe('실행됨')
  })

  it('잠금을_지원하면_잠금_안에서_재발급한다', async () => {
    const request = vi.fn((_name: string, task: () => Promise<unknown>) => task())
    Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
    onTestFinished(() => {
      Reflect.deleteProperty(navigator, 'locks')
    })
    reissueApi(() => issued(NEW))

    await refreshSession()

    expect(request).toHaveBeenCalledWith('auth-reissue', expect.any(Function))
    expect(session.getToken()).toBe(NEW)
  })
})
