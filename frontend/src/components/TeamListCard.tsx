import { Link } from 'react-router'
import type { SkillLevel } from '../api/team'
import { formatMannerScore, teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'

export type TeamListCardProps = {
  id: number
  name: string
  region: string
  skillLevel: SkillLevel
  /** 아직 불러오지 못한 값은 비워 두면 그 자리만 빠진다(내 팀은 따로 읽어 와서 늦게 채워진다). */
  memberCount?: number
  record?: { wins: number; draws: number; losses: number }
  mannerScore?: number | null
  /** 내 팀이면 이름에 노란 밑줄을 긋는다. */
  mine?: boolean
}

/** 팀 탭 목록의 한 줄. 누르면 팀 상세로 간다. */
export function TeamListCard(props: TeamListCardProps) {
  const { id, name, region, skillLevel, memberCount, record, mannerScore, mine } = props
  const meta = [
    memberCount === undefined ? null : `팀원 ${memberCount}명`,
    record ? `${record.wins}승 ${record.draws}무 ${record.losses}패` : null,
  ].filter(Boolean)
  return (
    <Link to={`/teams/${id}`} className="card team-list-card">
      <span className="team-card-initial" aria-hidden="true">
        {teamInitial(name)}
      </span>
      <span className="team-list-text">
        <span className="team-list-name">
          <strong className={mine ? 'req-card-me' : undefined}>{name}</strong>
        </span>
        <span className="team-hero-meta">
          <span className="hero-chip">{SKILL_LABELS[skillLevel]}</span>
          <span className="hero-chip">{region}</span>
        </span>
        {meta.length > 0 && <span className="team-list-meta">{meta.join(' · ')}</span>}
      </span>
      {mannerScore !== undefined && (
        <span className="team-list-manner">
          <span>매너</span>
          {mannerScore === null ? <em>평가 없음</em> : <strong>{formatMannerScore(mannerScore)}</strong>}
        </span>
      )}
    </Link>
  )
}
