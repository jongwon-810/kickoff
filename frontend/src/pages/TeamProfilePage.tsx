import { Link, useParams } from 'react-router'
import { ApiError } from '../api/error'
import { useTeamProfile } from '../api/team'
import { BackHeader } from '../components/BackHeader'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { TeamProfileBody } from '../components/TeamProfileBody'
import { TeamProfileHero } from '../components/TeamProfileHero'

/** 팀 탭에서 들어가는 팀 상세. 내 팀이든 아니든 모두 같은 화면이다. 관리는 내 정보의 내 팀에서 한다. */
export function TeamProfilePage() {
  const { teamId } = useParams()
  const id = Number(teamId)
  // 숫자가 아닌 주소는 서버에 묻지 않고 없는 팀으로 본다.
  if (!Number.isSafeInteger(id) || id <= 0) {
    return <TeamNotFound />
  }
  return <TeamProfile key={id} id={id} />
}

function TeamProfile({ id }: { id: number }) {
  const profile = useTeamProfile(id)

  if (profile.isError) {
    if (profile.error instanceof ApiError && profile.error.status === 404) {
      return <TeamNotFound />
    }
    return (
      <div className="page-body">
        <LoadError error={profile.error} onRetry={() => profile.refetch()} />
      </div>
    )
  }
  if (!profile.data) {
    return <p className="page-body">불러오는 중…</p>
  }
  return (
    <>
      <BackHeader to="/teams" label="뒤로" title="팀" />
      <div className="page-body team-detail">
        <TeamProfileHero profile={profile.data} />
        <TeamProfileBody profile={profile.data} />
      </div>
    </>
  )
}

export function TeamNotFound() {
  return (
    <>
      <PageHeader title="팀을 찾을 수 없어요" />
      <div className="page-body">
        <p>주소가 바뀌었거나 잘못 입력됐습니다.</p>
        <Link to="/teams">팀 목록으로</Link>
      </div>
    </>
  )
}
