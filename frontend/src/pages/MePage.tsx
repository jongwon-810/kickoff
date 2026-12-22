import { useState, type SubmitEvent } from 'react'
import { useLogout, type Member } from '../api/auth'
import { useMe, useUpdateMe } from '../api/member'
import { useMyTeams } from '../api/team'
import { NotificationSection } from '../components/InstallGuide'
import { MyTeams } from '../components/MyTeams'
import { PageHeader } from '../components/PageHeader'
import { TextField } from '../components/TextField'
import { nicknameError, phoneError } from './memberRules'

export function MePage() {
  // 한 번만 구독한다. 실패한 조회는 새 구독자가 생길 때 다시 요청돼 오류 안내가 사라지기 때문이다.
  const myTeams = useMyTeams()
  // 팀장은 번호를 지울 수 없다. 막는 것은 서버이고, 화면은 미리 알려 준다.
  const isLeader = myTeams.data?.some((team) => team.role === 'LEADER') ?? false

  return (
    <>
      <PageHeader title="내 정보" />
      <div className="page-body">
        <Profile isLeader={isLeader} />
        <MyTeams query={myTeams} />
        <NotificationSection />
        <LogoutButton />
      </div>
    </>
  )
}

function Profile({ isLeader }: { isLeader: boolean }) {
  const { data, isError, error, refetch } = useMe()

  // 데이터가 있을 때만 폼을 그려서, 회원이 바뀌면 입력 값과 저장 알림이 함께 사라지게 한다.
  if (data) {
    return <ProfileForm key={data.id} me={data} isLeader={isLeader} />
  }
  if (isError) {
    return (
      <>
        <p role="alert" className="alert">
          {error.message}
        </p>
        <button type="button" onClick={() => refetch()}>
          다시 시도
        </button>
      </>
    )
  }
  return <p>불러오는 중…</p>
}

function ProfileForm({ me, isLeader }: { me: Member; isLeader: boolean }) {
  const update = useUpdateMe()
  const [errors, setErrors] = useState<{ nickname?: string; phone?: string }>({})

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const nickname = String(form.get('nickname'))
    const phone = String(form.get('phone'))
    const nextErrors = { nickname: nicknameError(nickname), phone: phoneError(phone) }
    setErrors(nextErrors)
    update.reset()
    if (!Object.values(nextErrors).some(Boolean)) {
      update.mutate({ nickname, phone })
    }
  }

  return (
    <form className="form profile-card" noValidate onSubmit={handleSubmit}>
      <TextField label="이메일" type="email" value={me.email} readOnly />
      <TextField
        label="닉네임"
        name="nickname"
        autoComplete="nickname"
        defaultValue={me.nickname}
        error={errors.nickname}
      />
      <TextField
        label="전화번호 (선택)"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={me.phone ?? ''}
        error={errors.phone}
        hint={isLeader ? '팀장인 동안에는 지울 수 없어요' : undefined}
      />
      {update.isError && (
        <p role="alert" className="alert">
          {update.error.message}
        </p>
      )}
      {update.isSuccess && <p role="status">저장했습니다.</p>}
      <button type="submit" disabled={update.isPending}>
        저장
      </button>
    </form>
  )
}

function LogoutButton() {
  const logout = useLogout()

  return (
    <div className="logout">
      {logout.isError && (
        <p role="alert" className="alert">
          로그아웃하지 못했습니다. 다시 시도해 주세요.
        </p>
      )}
      <button
        type="button"
        className="text-button"
        disabled={logout.isPending}
        onClick={() => logout.mutate()}
      >
        로그아웃
      </button>
    </div>
  )
}
