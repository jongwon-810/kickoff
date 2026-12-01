import { useState, type SubmitEvent } from 'react'
import { useLogout, type Member } from '../api/auth'
import { useMe, useUpdateMe } from '../api/member'
import { PageHeader } from '../components/PageHeader'
import { TextField } from '../components/TextField'
import { nicknameError, phoneError } from './memberRules'

export function MePage() {
  return (
    <>
      <PageHeader title="내 정보" />
      <div className="page-body">
        <Profile />
        <LogoutButton />
      </div>
    </>
  )
}

function Profile() {
  const { data, isError, error, refetch } = useMe()

  // 데이터가 있을 때만 폼을 그려서, 회원이 바뀌면 입력 값과 저장 알림이 함께 사라지게 한다.
  if (data) {
    return <ProfileForm key={data.id} me={data} />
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

function ProfileForm({ me }: { me: Member }) {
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
    <form className="form" noValidate onSubmit={handleSubmit}>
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
