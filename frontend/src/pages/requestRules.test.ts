import { describe, expect, it } from 'vitest'
import { makePost } from '../test/postFixtures'
import { makeRequest } from '../test/requestFixtures'
import { agoLabel, groupByPost, pendingCount, sortReceivedGroups, sortSent } from './requestRules'

const post = (id: number, matchAt: string) => makePost({ id, matchAt })
const request = (id: number, postId: number, matchAt: string, status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELED') =>
  makeRequest({ id, status, post: post(postId, matchAt) })

describe('받은 신청 묶기', () => {
  it('같은 글의 신청을 한 묶음으로 모으고, 받은 순서를 지킨다', () => {
    const a = makeRequest({ id: 1, post: makePost({ id: 10 }) })
    const b = makeRequest({ id: 2, post: makePost({ id: 20 }) })
    const c = makeRequest({ id: 3, post: makePost({ id: 10 }) })

    const groups = groupByPost([a, b, c])

    expect(groups.map((group) => group.post.id)).toEqual([10, 20])
    expect(groups[0].requests.map((request) => request.id)).toEqual([1, 3])
    expect(groups[1].requests.map((request) => request.id)).toEqual([2])
  })

  it('신청이 없으면 묶음도 없다', () => {
    expect(groupByPost([])).toEqual([])
  })
})

describe('sortReceivedGroups', () => {
  it('답할 신청이 있는 경기, 확정된 경기, 모두 거절된 경기 순이고 각각 시작이 빠른 순이다', () => {
    const groups = groupByPost([
      request(1, 10, '2026-12-20T05:00:00Z', 'REJECTED'),
      request(2, 11, '2026-12-13T05:00:00Z', 'ACCEPTED'),
      request(3, 12, '2026-12-14T05:00:00Z', 'PENDING'),
      request(4, 13, '2026-12-12T05:00:00Z', 'PENDING'),
      request(5, 14, '2026-12-09T05:00:00Z', 'ACCEPTED'),
    ])

    expect(sortReceivedGroups(groups).map((group) => group.post.id)).toEqual([13, 12, 14, 11, 10])
  })

  it('받은 묶음 배열을 바꾸지 않는다', () => {
    const groups = groupByPost([
      request(1, 10, '2026-12-20T05:00:00Z', 'REJECTED'),
      request(2, 11, '2026-12-13T05:00:00Z', 'PENDING'),
    ])

    sortReceivedGroups(groups)

    expect(groups.map((group) => group.post.id)).toEqual([10, 11])
  })
})

describe('sortSent', () => {
  it('대기 중, 수락됨, 거절됨 순이고 각각 시작이 빠른 순이며 취소한 신청은 빠진다', () => {
    const sorted = sortSent([
      request(1, 10, '2026-12-09T05:00:00Z', 'REJECTED'),
      request(2, 11, '2026-12-20T05:00:00Z', 'PENDING'),
      request(3, 12, '2026-12-13T05:00:00Z', 'ACCEPTED'),
      request(4, 13, '2026-12-12T05:00:00Z', 'PENDING'),
      request(5, 14, '2026-12-08T05:00:00Z', 'CANCELED'),
    ])

    expect(sorted.map((item) => item.id)).toEqual([4, 2, 3, 1])
  })
})

describe('pendingCount', () => {
  it('대기 중인 신청만 센다', () => {
    expect(
      pendingCount([
        request(1, 10, '2026-12-09T05:00:00Z', 'PENDING'),
        request(2, 11, '2026-12-09T05:00:00Z', 'REJECTED'),
        request(3, 12, '2026-12-09T05:00:00Z', 'PENDING'),
      ]),
    ).toBe(2)
  })
})

describe('agoLabel', () => {
  const now = new Date('2026-12-08T12:00:00Z')

  it('방금, 분, 시간, 일 순으로 줄여서 말한다', () => {
    expect(agoLabel('2026-12-08T11:59:40Z', now)).toBe('방금')
    expect(agoLabel('2026-12-08T11:57:00Z', now)).toBe('3분 전')
    expect(agoLabel('2026-12-08T09:00:00Z', now)).toBe('3시간 전')
    expect(agoLabel('2026-12-07T13:00:00Z', now)).toBe('23시간 전')
    expect(agoLabel('2026-12-05T10:00:00Z', now)).toBe('3일 전')
  })

  it('미래 시각이어도 방금으로 본다', () => {
    expect(agoLabel('2026-12-08T12:05:00Z', now)).toBe('방금')
  })
})
