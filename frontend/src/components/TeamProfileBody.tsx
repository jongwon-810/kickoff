import { Link } from 'react-router'
import type { TeamProfile } from '../api/team'
import { TeamActivityCard } from './TeamActivityCard'
import { TeamFormationCard } from './TeamFormationCard'
import { TeamRecentGames } from './TeamRecentGames'
import { TeamReputation } from './TeamReputation'

/**
 * 팀 소개 아래의 공통 본문. 상대를 고를 때 먼저 보는 평판·전적과 최근 경기가 위, 활동과 포메이션이 아래다.
 * 팀 탭에서는 누구에게나 같고, 내 정보에서 들어온 팀장에게는 editable로 비어 있는 포메이션을 채우라는 안내가 붙는다.
 */
export function TeamProfileBody({ profile, editable = false }: { profile: TeamProfile; editable?: boolean }) {
  return (
    <>
      <TeamReputation id={profile.id} />
      <TeamRecentGames games={profile.recentGames} />
      <TeamActivityCard profile={profile} />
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
    </>
  )
}
