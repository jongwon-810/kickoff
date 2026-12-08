import { Link } from 'react-router'
import type { TeamProfile } from '../api/team'
import { teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'

type Props = {
  profile: TeamProfile
  /** 소개가 비어 있을 때 팀장에게 보여 줄 "소개 적기" 링크. 팀장이 아니면 빈 소개는 그리지 않는다. */
  editable?: boolean
}

/** 팀 상세 맨 위: 이니셜, 이름, 모집 중 표시, 실력·지역·팀원 수, 소개. */
export function TeamProfileHero({ profile, editable = false }: Props) {
  return (
    <section className="card team-hero" aria-label="팀 소개">
      <span className="team-hero-initial" aria-hidden="true">
        {teamInitial(profile.name)}
      </span>
      <div className="team-hero-name">
        <h1>{profile.name}</h1>
      </div>
      <p className="team-hero-meta">
        <span className="hero-chip">{SKILL_LABELS[profile.skillLevel]}</span>
        <span className="hero-chip">{profile.region}</span>
        <span className="hero-chip">팀원 {profile.memberCount}명</span>
      </p>
      {profile.intro ? (
        <p className="team-intro">{profile.intro}</p>
      ) : (
        editable && (
          <Link to={`/teams/${profile.id}/edit`} className="team-intro is-empty">
            팀 소개를 적어 보세요
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        )
      )}
    </section>
  )
}
