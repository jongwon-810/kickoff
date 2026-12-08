// 신청 입력 규칙과 표시 이름. 서버(request/dto, request/domain)와 같게 유지한다.
import type { MatchRequest, RequestStatus } from '../api/request'
import type { MyTeam } from '../api/team'

export const STATUS_LABELS: Record<RequestStatus, string> = {
  PENDING: '대기 중',
  ACCEPTED: '수락됨',
  REJECTED: '거절됨',
  CANCELED: '취소함',
}

/** 신청 메시지 최대 길이. 서버와 같다. */
export const MESSAGE_MAX = 200

export function messageError(message: string) {
  return message.trim().length > MESSAGE_MAX ? `메시지는 ${MESSAGE_MAX}자까지 쓸 수 있어요.` : undefined
}

/** 팀장이나 운영진만 신청하고, 신청을 보고, 취소할 수 있다. */
export function isManager(team: MyTeam) {
  return team.role === 'LEADER' || team.role === 'MANAGER'
}

/** 같은 글(경기)에 온 신청 묶음. 글 정보는 첫 신청에서 가져온다. */
export type PostGroup = { post: MatchRequest['post']; requests: MatchRequest[] }

/** 받은 신청을 글별로 묶는다. 묶음과 묶음 안의 순서는 받은 순서(서버가 대기 중 먼저, 그다음 최신순으로 준다)를 따른다. */
export function groupByPost(requests: MatchRequest[]): PostGroup[] {
  const groups = new Map<number, PostGroup>()
  for (const request of requests) {
    const group = groups.get(request.post.id)
    if (group) {
      group.requests.push(request)
    } else {
      groups.set(request.post.id, { post: request.post, requests: [request] })
    }
  }
  return [...groups.values()]
}

/** 한 경기 묶음이 신청 탭에서 놓이는 자리. 답할 신청이 있으면 위, 확정은 그다음, 모두 거절됐으면 맨 뒤. */
function receivedRank(group: PostGroup) {
  if (group.requests.some((request) => request.status === 'PENDING')) return 0
  if (group.requests.some((request) => request.status === 'ACCEPTED')) return 1
  return 2
}

const startsAt = (post: MatchRequest['post']) => Date.parse(post.matchAt)

/** 받은 신청 묶음 정렬: 답할 신청 → 확정 → 모두 거절, 각각 시작이 빠른 순. */
export function sortReceivedGroups(groups: PostGroup[]): PostGroup[] {
  return [...groups].sort(
    (a, b) => receivedRank(a) - receivedRank(b) || startsAt(a.post) - startsAt(b.post) || a.post.id - b.post.id,
  )
}

const SENT_RANK: Record<RequestStatus, number> = { PENDING: 0, ACCEPTED: 1, REJECTED: 2, CANCELED: 3 }

/** 보낸 신청 정렬: 대기 중 → 수락됨 → 거절됨, 각각 시작이 빠른 순. 취소한 신청은 뺀다. */
export function sortSent(requests: MatchRequest[]): MatchRequest[] {
  return requests
    .filter((request) => request.status !== 'CANCELED')
    .sort(
      (a, b) =>
        SENT_RANK[a.status] - SENT_RANK[b.status] || startsAt(a.post) - startsAt(b.post) || a.id - b.id,
    )
}

/** 신청한 지 얼마나 됐는지. "방금", "3분 전", "2시간 전", "4일 전". */
export function agoLabel(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60000)
  if (minutes < 1) return '방금'
  if (minutes < 60) return `${minutes}분 전`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}시간 전` : `${Math.floor(hours / 24)}일 전`
}

/** 아직 답하지 않은(대기 중인) 신청의 수. */
export function pendingCount(requests: MatchRequest[]): number {
  return requests.filter((request) => request.status === 'PENDING').length
}
