import type { Post } from '../api/post'
import type { MatchRequest } from '../api/request'
import type { MyTeam } from '../api/team'
import { isManager } from './requestRules'

/** 모집글 상세 아래의 신청 영역이 어떤 모양인지. */
export type ApplyState =
  | { kind: 'login' }
  | { kind: 'closed' }
  | { kind: 'no-team' }
  | { kind: 'members-only' }
  | { kind: 'can-apply'; teams: MyTeam[] }
  /** 대기 중인 신청이 있다. */
  | { kind: 'sent'; request: MatchRequest }
  | { kind: 'accepted'; request: MatchRequest }
  | { kind: 'rejected'; request: MatchRequest }
  /** 보여 줄 신청 영역이 없다(주최 팀 쪽이거나 마감된 글에 낸 신청이 없을 때). */
  | { kind: 'hidden' }

type Input = {
  post: Post
  authenticated: boolean
  myTeams: MyTeam[]
  /** 내 팀들이 이 글에 낸 신청. 취소한 신청이 섞여 있어도 된다. */
  mine: MatchRequest[]
}

/**
 * 신청 영역의 상태. 낸 신청의 결과(수락 → 대기 → ...)가 먼저이고, 그다음에 새로 신청할 수 있는지를 본다.
 * 취소한 신청은 없는 것으로 친다(같은 글에 다시 낼 수 있다). 주최 팀은 자기 글에 신청할 수 없지만,
 * 그 팀의 운영진이 팀장인 다른 팀으로는 신청할 수 있다.
 */
export function deriveApplyState({ post, authenticated, myTeams, mine }: Input): ApplyState {
  if (!authenticated) return post.status === 'OPEN' ? { kind: 'login' } : { kind: 'closed' }

  const sent = mine.filter((request) => request.status !== 'CANCELED')
  const accepted = sent.find((request) => request.status === 'ACCEPTED')
  if (accepted) return { kind: 'accepted', request: accepted }
  const pending = sent.find((request) => request.status === 'PENDING')
  if (pending) return { kind: 'sent', request: pending }

  const open = post.status === 'OPEN'
  const sentTeamIds = new Set(sent.map((request) => request.applicant.id))
  const teams = myTeams.filter((team) => isManager(team) && team.id !== post.host.id && !sentTeamIds.has(team.id))
  if (open && teams.length > 0) return { kind: 'can-apply', teams }

  const rejected = sent.find((request) => request.status === 'REJECTED')
  if (rejected) return { kind: 'rejected', request: rejected }

  const hostSide = post.canManage === true
  if (!open) return hostSide ? { kind: 'hidden' } : { kind: 'closed' }
  if (myTeams.length === 0) return { kind: 'no-team' }
  return hostSide ? { kind: 'hidden' } : { kind: 'members-only' }
}
