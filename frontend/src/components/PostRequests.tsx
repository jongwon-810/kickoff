import type { Post } from '../api/post'
import { usePostRequests } from '../api/request'
import { useMyTeams } from '../api/team'
import { LoadError } from './LoadError'
import { ApplicantRow } from './ApplicantRow'

/**
 * 주최 팀의 팀장·운영진이 글 상세에서 보는 받은 신청. 팀장은 수락·거절하고, 운영진은 보기만 한다.
 * 취소한 신청은 주최 팀에게 의미가 없어 보이지 않는다.
 */
export function PostRequests({ post }: { post: Post }) {
  const query = usePostRequests(post.id, true)
  const myTeams = useMyTeams()
  const isLeader = myTeams.data?.some((team) => team.id === post.host.id && team.role === 'LEADER') ?? false
  const open = post.status === 'OPEN'

  if (query.isError) {
    return <LoadError error={query.error} onRetry={() => query.refetch()} />
  }
  if (!query.data) {
    return <p>신청을 불러오는 중…</p>
  }

  const requests = query.data.filter((request) => request.status !== 'CANCELED')
  return (
    <section className="team-section req-box" aria-labelledby="received-title">
      <h2 id="received-title">받은 신청 {requests.length}건</h2>
      {requests.length === 0 ? (
        <p>{open ? '아직 신청한 팀이 없어요.' : '받은 신청이 없었어요.'}</p>
      ) : (
        <ul className="applicant-list">
          {requests.map((request) => (
            <ApplicantRow key={request.id} request={request} canDecide={isLeader && open} />
          ))}
        </ul>
      )}
      {open && !isLeader && myTeams.data && requests.some((request) => request.status === 'PENDING') && (
        <p className="hint">수락과 거절은 팀장만 할 수 있어요.</p>
      )}
    </section>
  )
}
