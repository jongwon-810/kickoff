import { useTeamProfile, useTeamReputation, type MyTeam } from '../api/team'
import { TeamListCard } from './TeamListCard'

/** 팀 탭 맨 위에 고정하는 내 팀. 전적·팀원 수는 팀 상세와 평판 조회로 따로 읽어 와서 늦게 채운다. */
export function MyTeamCard({ team }: { team: MyTeam }) {
  const profile = useTeamProfile(team.id)
  const reputation = useTeamReputation(team.id)
  return (
    <TeamListCard
      {...team}
      mine
      memberCount={profile.data?.memberCount}
      record={reputation.data}
      mannerScore={reputation.data?.mannerScore}
    />
  )
}
