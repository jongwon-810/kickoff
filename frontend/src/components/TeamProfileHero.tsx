import { Link } from 'react-router'
import type { TeamProfile } from '../api/team'
import { teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { Chevron } from './Chevron'

type Props = {
  profile: TeamProfile
  /** 소개가 비어 있을 때 팀장에게 보여 줄 "소개 적기" 링크. 팀장이 아니면 빈 소개는 그리지 않는다. */
  editable?: boolean
}

/** 팀 상세 맨 위: 이니셜, 이름, 실력·지역·팀원 수, 소개. */
export function TeamProfileHero({ profile, editable = false }: Props) {
  return (
    <section className="team-hero" aria-label="팀 소개">
      <div className="team-hero-top">
        <span className="team-card-initial" aria-hidden="true">
          {teamInitial(profile.name)}
        </span>
        <div>
          <h1>{profile.name}</h1>
          <p>{`${SKILL_LABELS[profile.skillLevel]} · ${profile.region} · 팀원 ${profile.memberCount}명`}</p>
        </div>
      </div>
      {profile.intro ? (
        <p className="team-intro">{profile.intro}</p>
      ) : (
        editable && (
          <Link to={`/teams/${profile.id}/edit`} className="team-intro is-empty">
            팀 소개를 적어 보세요
            <Chevron />
          </Link>
        )
      )}
    </section>
  )
}
