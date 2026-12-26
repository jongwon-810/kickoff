import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useLogout, type Member } from '../api/auth'
import { useMe, useUpdateMe } from '../api/member'
import { useMyTeams } from '../api/team'
import { NotificationSection } from '../components/InstallGuide'
import { MyTeams } from '../components/MyTeams'
import { PageHeader } from '../components/PageHeader'
import { TextField } from '../components/TextField'
import { formatPhone, nicknameError, phoneError } from './memberRules'

export function MePage() {
  // 한 번만 구독한다. 실패한 조회는 새 구독자가 생길 때 다시 요청돼 오류 안내가 사라지기 때문이다.
  const myTeams = useMyTeams()
  // 팀장은 번호를 지울 수 없다. 막는 것은 서버이고, 화면은 미리 알려 준다.
  const isLeader = myTeams.data?.some((team) => team.role === 'LEADER') ?? false

  return (
    <>
      <PageHeader title="내 정보" />
      <div className="page-body me-page">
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

  // 회원마다 새로 그려서, 회원이 바뀌면 입력 값과 저장 알림이 함께 사라지게 한다.
  if (data) {
    return <ProfileCard key={data.id} me={data} isLeader={isLeader} />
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

/** 평소에는 닉네임과 연락처만 보이고, 수정을 눌러야 입력 칸이 열린다. 저장하거나 취소하면 다시 닫힌다. */
function ProfileCard({ me, isLeader }: { me: Member; isLeader: boolean }) {
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)

  // 입력 칸이 닫히면 초점이 갈 곳을 잃으므로 수정 버튼으로 돌려준다.
  useEffect(() => {
    if (editing || !returnFocus.current) return
    returnFocus.current = false
    editButton.current?.focus()
  }, [editing])

  function close(success: boolean) {
    returnFocus.current = true
    setSaved(success)
    setEditing(false)
  }

  if (editing) {
    return <ProfileForm me={me} isLeader={isLeader} onSaved={() => close(true)} onCancel={() => close(false)} />
  }
  return (
    <section className="profile" aria-label="내 프로필">
      <div className="profile-text">
        <strong>{me.nickname}</strong>
        <span>{me.email}</span>
        {me.phone && <span>{formatPhone(me.phone)}</span>}
        {saved && <p role="status">저장했습니다.</p>}
      </div>
      <button
        ref={editButton}
        type="button"
        className="secondary small"
        onClick={() => {
          setSaved(false)
          setEditing(true)
        }}
      >
        수정
      </button>
    </section>
  )
}

function ProfileForm({
  me,
  isLeader,
  onSaved,
  onCancel,
}: {
  me: Member
  isLeader: boolean
  onSaved: () => void
  onCancel: () => void
}) {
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
      update.mutate({ nickname, phone }, { onSuccess: onSaved })
    }
  }

  return (
    <form className="form profile-form" noValidate onSubmit={handleSubmit}>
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
      <div className="form-actions">
        <button type="button" className="req-decline" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="primary" disabled={update.isPending}>
          저장
        </button>
      </div>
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
