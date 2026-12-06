import { describe, expect, it } from 'vitest'
import { makePost } from '../test/postFixtures'
import { makeRequest } from '../test/requestFixtures'
import { groupByPost } from './requestRules'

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
