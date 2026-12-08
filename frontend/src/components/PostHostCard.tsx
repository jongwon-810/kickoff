import { Link } from 'react-router'
import type { PostHost } from '../api/post'
import { formatMannerScore, teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'

/** 상세의 주최 팀 카드. 팀 평판을 숫자로 보여 주고 팀 화면으로 이어 준다. */
export function PostHostCard({ host }: { host: PostHost }) {
  return (
    <section className="host-card" aria-labelledby="host-title">
      <h2 id="host-title" className="host-card-label">
        주최 팀
      </h2>
      <div className="host-card-head">
        <span className="post-card-initial" aria-hidden="true">
          {teamInitial(host.name)}
        </span>
        <div className="host-card-who">
          <strong className="host-card-name">{host.name}</strong>
          <span className="post-card-sub">
            {host.region} · {SKILL_LABELS[host.skillLevel]}
          </span>
        </div>
        <Link to={`/teams/${host.id}`} className="team-link">
          팀 보기
        </Link>
      </div>
      <div className="trust-row">
        <span className="trust-manner">{formatMannerScore(host.mannerScore)}</span>
        {host.reviewCount > 0 && <span>평가 {host.reviewCount}건</span>}
        <span>노쇼 {host.noShowCount}</span>
        <span>당일 취소 {host.lateCancelCount}</span>
      </div>
    </section>
  )
}
