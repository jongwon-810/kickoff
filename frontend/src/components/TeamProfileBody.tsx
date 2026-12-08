import { Link } from 'react-router'
import type { TeamProfile } from '../api/team'
import { TeamActivityCard } from './TeamActivityCard'
import { TeamFormationCard } from './TeamFormationCard'
import { TeamProfileHero } from './TeamProfileHero'
import { TeamRecentGames } from './TeamRecentGames'
import { TeamReputation } from './TeamReputation'

/**
 * 팀 상세의 공통 본문: 소개, 주요 포메이션, 활동, 평판·전적, 최근 경기.
 * 팀 탭에서는 누구에게나 같고, 내 정보에서 들어온 팀장에게는 editable로 비어 있는 곳에 채우라는 안내가 붙는다.
 */
export function TeamProfileBody({ profile, editable = false }: { profile: TeamProfile; editable?: boolean }) {
  return (
    <>
      <TeamProfileHero profile={profile} editable={editable} />
      <TeamFormationCard
        profile={profile}
        emptyAction={
          editable ? (
            <Link to={`/teams/${profile.id}/edit`} className="button-link primary">
              대표 포메이션 정하기
            </Link>
          ) : undefined
        }
      />
      <TeamActivityCard profile={profile} />
      <TeamReputation id={profile.id} />
      <TeamRecentGames games={profile.recentGames} />
    </>
  )
}
