import { useRef, useState } from 'react'
import type { PostHost } from '../api/post'
import { formatMannerScore, teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { StatCells } from './StatCells'
import { TeamInfoDialog } from './TeamInfoDialog'

/** 상세의 주최 팀 카드. 팀 평판을 숫자로 보여 주고, 팀 보기는 화면을 옮기지 않고 팝업으로 연다. */
export function PostHostCard({ host }: { host: PostHost }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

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
        <button ref={trigger} type="button" className="team-link-button" onClick={() => setOpen(true)}>
          팀 보기
        </button>
      </div>
      <StatCells
        cells={[
          { label: '매너', value: formatMannerScore(host.mannerScore), tone: host.mannerScore === null ? 'muted' : undefined },
          { label: '평가', value: `${host.reviewCount}건` },
          { label: '노쇼', value: host.noShowCount, tone: host.noShowCount > 0 ? 'warn' : undefined },
          { label: '당일 취소', value: host.lateCancelCount, tone: host.lateCancelCount > 0 ? 'warn' : undefined },
        ]}
      />
      {open && (
        <TeamInfoDialog
          host={host}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        />
      )}
    </section>
  )
}
