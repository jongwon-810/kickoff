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
