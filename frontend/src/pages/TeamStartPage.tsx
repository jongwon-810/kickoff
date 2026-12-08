import { useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useJoinTeam } from '../api/team'
import { BackHeader } from '../components/BackHeader'
import { TextField } from '../components/TextField'

/** 팀이 필요할 때 오는 화면: 새 팀 만들기와 초대 코드 가입. */
export function TeamStartPage() {
  return (
    <>
      <BackHeader to="/me" label="뒤로" />
      <div className="page-body team-start">
        <div className="team-start-title">
          <h1>
            경기를 잡으려면
            <br />
            <span className="highlight">팀</span>이 필요해요
          </h1>
          <p>팀장과 운영진이 경기를 신청할 수 있어요.</p>
        </div>

        <section className="start-card start-card-new" aria-labelledby="new-team-title">
          <h2 id="new-team-title">새 팀 만들기</h2>
          <p>내가 팀장이 돼요. 전화번호 등록이 필요해요.</p>
          <Link to="/teams/new" className="button-link">
            팀 만들기
          </Link>
        </section>

        <JoinForm />

        <Link to="/" className="browse-link">
          나중에 하고 경기 둘러보기
        </Link>
      </div>
    </>
  )
}

function JoinForm() {
  const join = useJoinTeam()
  const navigate = useNavigate()
  const [error, setError] = useState<string>()

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // 서버도 같은 방식으로 맞추지만, 보내는 값을 미리 정리해 둔다.
    const inviteCode = String(new FormData(event.currentTarget).get('inviteCode'))
      .replace(/\s/g, '')
      .toUpperCase()
    join.reset()
    if (!inviteCode) {
      setError('초대 코드를 입력해 주세요.')
      return
    }
    setError(undefined)
    join.mutate(
      { inviteCode },
      { onSuccess: (team) => navigate(`/me/teams/${team.id}`, { replace: true }) },
    )
  }

  return (
    <section className="start-card" aria-labelledby="join-team-title">
      <h2 id="join-team-title">초대 코드로 들어가기</h2>
      <p>팀원에게 받은 코드를 입력하세요.</p>
      <form className="form" noValidate onSubmit={handleSubmit}>
        <TextField label="초대 코드" name="inviteCode" autoComplete="off" error={error} />
        {join.isError && (
          <p role="alert" className="alert">
            {join.error.message}
          </p>
        )}
        <button type="submit" className="secondary" disabled={join.isPending}>
          팀 참여하기
        </button>
      </form>
    </section>
  )
}
