import { useTeamsPosts } from '../api/post'
import { useMyTeams } from '../api/team'
import { useSession } from '../api/useSession'
import { isManager } from './requestRules'

/**
 * 내가 팀장·운영진인 팀들과 그 팀들의 글. 로그인하지 않았으면 아무것도 묻지 않는다.
 * 모집 탭의 `우리 팀 글` 탭(숫자)과 우리 팀 글 화면이 같이 쓴다.
 */
export function useManagedTeamPosts() {
  const authenticated = useSession() === 'authenticated'
  const myTeams = useMyTeams({ enabled: authenticated })
  const teams = (myTeams.data ?? []).filter(isManager)
  const posts = useTeamsPosts(teams.map((team) => team.id))
  const pending = posts.reduce(
    (sum, query) =>
      sum + (query.data?.items ?? []).reduce((inner, post) => inner + (post.status === 'OPEN' ? post.pendingCount : 0), 0),
    0,
  )
  return { authenticated, myTeams, teams, posts, pending }
}
