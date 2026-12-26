import type { PostHost } from '../api/post'
import { formatMannerScore, teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { StatRow } from './StatRow'
import { TeamPopupButton } from './TeamPopupButton'

/** 상세의 주최 팀. 팀 평판을 숫자로 보여 주고, 팀 보기는 화면을 옮기지 않고 팝업으로 연다. */
export function PostHostCard({ host }: { host: PostHost }) {
  return (
    <section className="band-section" aria-labelledby="host-title">
      <h2 id="host-title">주최 팀</h2>
      <div className="host-head">
        <span className="team-card-initial" aria-hidden="true">
          {teamInitial(host.name)}
        </span>
        <span className="team-card-text">
          <strong>{host.name}</strong>
          <span>{`${SKILL_LABELS[host.skillLevel]} · ${host.region}`}</span>
        </span>
        <TeamPopupButton team={host} className="host-open">
          팀 보기
        </TeamPopupButton>
      </div>
      <StatRow
        cells={[
          { label: '매너', value: formatMannerScore(host.mannerScore), tone: host.mannerScore === null ? 'muted' : undefined },
          { label: '평가', value: `${host.reviewCount}건` },
          { label: '노쇼', value: host.noShowCount, tone: host.noShowCount > 0 ? 'warn' : undefined },
          { label: '당일 취소', value: host.lateCancelCount, tone: host.lateCancelCount > 0 ? 'warn' : undefined },
        ]}
      />
    </section>
  )
}
