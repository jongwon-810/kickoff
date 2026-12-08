import { useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/error'
import { useMyTeams, useTeamProfile, useUpdateTeam, type SkillLevel, type TeamProfile } from '../api/team'
import { BackHeader } from '../components/BackHeader'
import { LoadError } from '../components/LoadError'
import { TeamFields } from '../components/TeamFields'
import { TeamProfileFields, type ProfileDraft } from '../components/TeamProfileFields'
import { readTeamForm } from './teamRules'

export function TeamEditPage() {
  const { teamId } = useParams()
  const id = Number(teamId)
  // 숫자가 아닌 주소는 서버에 묻지 않고 없는 팀으로 본다.
  if (!Number.isSafeInteger(id) || id <= 0) {
    return <EditShell id={id} title="팀을 찾을 수 없어요" />
  }
  return <TeamEdit key={id} id={id} />
}

function TeamEdit({ id }: { id: number }) {
  const team = useTeamProfile(id)
  const myTeams = useMyTeams()

  if (team.isError && team.error instanceof ApiError && team.error.status === 404) {
    return <EditShell id={id} title="팀을 찾을 수 없어요" />
  }
  const failure = team.isError ? team : myTeams.isError ? myTeams : undefined
  if (failure) {
    return (
      <EditShell id={id} title="팀 정보 수정">
        <LoadError error={failure.error!} onRetry={() => failure.refetch()} />
      </EditShell>
    )
  }
  if (!team.data || !myTeams.data) {
    return (
      <EditShell id={id} title="팀 정보 수정">
        <p>불러오는 중…</p>
      </EditShell>
    )
  }
  const isLeader = myTeams.data.some((mine) => mine.id === id && mine.role === 'LEADER')
  return (
    <EditShell id={id} title="팀 정보 수정">
      {isLeader ? (
        <EditForm team={team.data} />
      ) : (
        <>
          <p>팀장만 수정할 수 있어요.</p>
          <Link to={`/me/teams/${id}`}>팀으로 돌아가기</Link>
        </>
      )}
    </EditShell>
  )
}

function EditShell({
  id,
  title,
  children,
}: {
  id: number
  title: string
  children?: React.ReactNode
}) {
  // 없는 팀이나 잘못된 주소에는 돌아갈 팀이 없다.
  const valid = Number.isSafeInteger(id) && id > 0
  return (
    <>
      <BackHeader to={valid ? `/me/teams/${id}` : '/'} label="뒤로" />
      <header className="page-header">
        <h1>{title}</h1>
      </header>
      <div className="page-body">
        {children ?? (
          <>
            <p>주소가 바뀌었거나 잘못 입력됐습니다.</p>
            <Link to="/">홈으로</Link>
          </>
        )}
      </div>
    </>
  )
}

function EditForm({ team }: { team: TeamProfile }) {
  const navigate = useNavigate()
  const update = useUpdateTeam(team.id)
  const [errors, setErrors] = useState<ReturnType<typeof readTeamForm>['errors']>({})
  const [draft, setDraft] = useState<ProfileDraft>({
    intro: team.intro ?? '',
    formations: { ELEVEN: team.formationsEleven, SIX: team.formationsSix },
    playDays: team.playDays,
    playTimes: team.playTimes,
  })
  const back = `/me/teams/${team.id}`

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const { values, errors: nextErrors } = readTeamForm(new FormData(event.currentTarget))
    setErrors(nextErrors)
    update.reset()
    if (!Object.values(nextErrors).some(Boolean)) {
      update.mutate(
        {
          name: values.name,
          region: values.region,
          skillLevel: values.skillLevel as SkillLevel,
          // 빈 소개와 빈 목록은 서버에서 비움을 뜻한다.
          intro: draft.intro.trim(),
          formationsEleven: draft.formations.ELEVEN,
          formationsSix: draft.formations.SIX,
          playDays: draft.playDays,
          playTimes: draft.playTimes,
        },
        { onSuccess: () => navigate(back) },
      )
    }
  }

  return (
    <form className="form team-edit-form" noValidate onSubmit={handleSubmit}>
      <TeamFields errors={errors} defaults={team} />
      <hr className="form-divider" />
      <TeamProfileFields draft={draft} onChange={setDraft} />
      {update.isError && (
        <p role="alert" className="alert">
          {update.error.message}
        </p>
      )}
      <div className="form-bar">
        <Link to={back} className="button-link secondary">
          취소
        </Link>
        <button type="submit" disabled={update.isPending}>
          저장
        </button>
      </div>
    </form>
  )
}
