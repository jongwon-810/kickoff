import axios from 'axios'
import { delay, http, HttpResponse } from 'msw'
import { server } from '../test/server'
import { apiClient } from './client'

const URL = '*/api/v1/test'
const UNKNOWN_MESSAGE = '서버 응답을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.'

describe('apiClient', () => {
  it('성공 응답을 돌려준다', async () => {
    server.use(http.get(URL, () => HttpResponse.json({ ok: true })))

    const response = await apiClient.get('/test')

    expect(response.data).toEqual({ ok: true })
  })

  it('공통 에러 본문을 ApiError로 바꾼다', async () => {
    server.use(
      http.get(URL, () => HttpResponse.json({ code: 'NOT_FOUND', message: '없음' }, { status: 404 })),
    )

    await expect(apiClient.get('/test')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'NOT_FOUND',
      message: '없음',
      status: 404,
    })
  })

  it('연결 실패는 NETWORK_ERROR', async () => {
    server.use(http.get(URL, () => HttpResponse.error()))

    await expect(apiClient.get('/test')).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: '서버에 연결할 수 없습니다.',
      status: null,
    })
  })

  it('본문 없는 502는 UNKNOWN_ERROR', async () => {
    server.use(http.get(URL, () => new HttpResponse(null, { status: 502 })))

    await expect(apiClient.get('/test')).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
      message: UNKNOWN_MESSAGE,
      status: 502,
    })
  })

  it('200 HTML은 UNKNOWN_ERROR', async () => {
    server.use(http.get(URL, () => HttpResponse.html('<!doctype html><p>index</p>')))

    await expect(apiClient.get('/test')).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
      message: UNKNOWN_MESSAGE,
      status: 200,
    })
  })

  it('취소는 ApiError가 아니다', async () => {
    server.use(
      http.get(URL, async () => {
        await delay('infinite')
        return HttpResponse.json({})
      }),
    )
    const controller = new AbortController()

    const request = apiClient.get('/test', { signal: controller.signal })
    controller.abort()

    const error = await request.catch((e: unknown) => e)
    expect(axios.isCancel(error)).toBe(true)
  })
})
