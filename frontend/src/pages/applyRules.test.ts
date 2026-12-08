import { describe, expect, it } from 'vitest'
import { makePost } from '../test/postFixtures'
import { makeMyTeam, makeRequest } from '../test/requestFixtures'
import { deriveApplyState } from './applyRules'

const open = makePost({ canManage: false })
const team = makeMyTeam() // 새벽FC(20) 팀장

function derive(overrides: Partial<Parameters<typeof deriveApplyState>[0]> = {}) {
  return deriveApplyState({ post: open, authenticated: true, myTeams: [team], mine: [], ...overrides })
}

describe('신청 영역의 상태', () => {
  it('로그인하지 않았으면 login', () => {
    expect(derive({ authenticated: false, myTeams: [] })).toEqual({ kind: 'login' })
  })

  it('마감된 글을 로그인 전에 보면 closed', () => {
    expect(derive({ authenticated: false, myTeams: [], post: makePost({ status: 'CLOSED' }) })).toEqual({ kind: 'closed' })
  })

  it('팀장·운영진인 팀이 있으면 can-apply', () => {
    const manager = makeMyTeam({ id: 21, role: 'MANAGER' })
    expect(derive({ myTeams: [team, manager] })).toEqual({ kind: 'can-apply', teams: [team, manager] })
  })

  it('대기 중인 신청이 있으면 sent', () => {
    const request = makeRequest()
    expect(derive({ mine: [request] })).toEqual({ kind: 'sent', request })
  })

  it('수락된 신청이 있으면 마감된 글에서도 accepted', () => {
    const request = makeRequest({ status: 'ACCEPTED', gameId: 9 })
    expect(derive({ post: makePost({ status: 'CLOSED', canManage: false }), mine: [request] })).toEqual({
      kind: 'accepted',
      request,
    })
  })

  it('거절된 신청이 있으면 rejected', () => {
    const request = makeRequest({ status: 'REJECTED' })
    expect(derive({ mine: [request] })).toEqual({ kind: 'rejected', request })
  })

  it('마감됐고 낸 신청이 없으면 closed', () => {
    expect(derive({ post: makePost({ status: 'EXPIRED', canManage: false }) })).toEqual({ kind: 'closed' })
  })

  it('팀이 하나도 없으면 no-team', () => {
    expect(derive({ myTeams: [] })).toEqual({ kind: 'no-team' })
  })

  it('팀원뿐이면 members-only', () => {
    expect(derive({ myTeams: [makeMyTeam({ role: 'MEMBER' })] })).toEqual({ kind: 'members-only' })
  })

  it('주최 팀만 속해 있으면 hidden이다(열린 글, 마감된 글 모두)', () => {
    const host = makeMyTeam({ id: 10, name: '번개FC' })
    const mine = makePost({ canManage: true })
    expect(derive({ post: mine, myTeams: [host] })).toEqual({ kind: 'hidden' })
    expect(derive({ post: makePost({ status: 'CLOSED', canManage: true }), myTeams: [host] })).toEqual({
      kind: 'hidden',
    })
  })

  it('주최 팀의 일반 멤버는 팀장·운영진이 아니어서 hidden', () => {
    const member = makeMyTeam({ id: 10, role: 'MEMBER' })
    expect(derive({ post: makePost({ canManage: false }), myTeams: [member] })).toEqual({ kind: 'members-only' })
  })

  it('취소한 신청만 있으면 다시 can-apply', () => {
    const canceled = makeRequest({ status: 'CANCELED' })
    expect(derive({ mine: [canceled] })).toEqual({ kind: 'can-apply', teams: [team] })
  })

  it('주최 팀의 운영진이 다른 팀의 팀장이면 그 팀만 can-apply', () => {
    const host = makeMyTeam({ id: 10, name: '번개FC', role: 'MANAGER' })
    expect(derive({ post: makePost({ canManage: true }), myTeams: [host, team] })).toEqual({
      kind: 'can-apply',
      teams: [team],
    })
  })

  it('거절된 팀 하나와 아직 안 낸 다른 팀이 있으면 거절된 팀을 뺀 can-apply', () => {
    const other = makeMyTeam({ id: 21, name: '야간FC' })
    const rejected = makeRequest({ status: 'REJECTED' })
    expect(derive({ myTeams: [team, other], mine: [rejected] })).toEqual({ kind: 'can-apply', teams: [other] })
  })

  it('마감된 글이면 아직 안 낸 팀이 있어도 새로 신청할 수 없다', () => {
    expect(derive({ post: makePost({ status: 'CLOSED', canManage: false }) })).toEqual({ kind: 'closed' })
  })
})
