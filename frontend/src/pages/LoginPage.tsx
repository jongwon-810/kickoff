import { useState, type SubmitEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { useLogin } from '../api/auth'
import { AuthHeader } from '../components/AuthHeader'
import { TextField } from '../components/TextField'
import { emailError, passwordError } from './memberRules'

export function LoginPage() {
  const login = useLogin()
  const { state } = useLocation()
  const notice = (state as { notice?: string } | null)?.notice
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const password = String(form.get('password'))
    const nextErrors = { email: emailError(email), password: passwordError(password) }
    setErrors(nextErrors)
    login.reset()
    if (!Object.values(nextErrors).some(Boolean)) {
      // 성공한 뒤의 이동은 GuestOnly가 한다.
      login.mutate({ email, password })
    }
  }

  return (
    <>
      <AuthHeader>
        로그인하고 <br />
        <span className="highlight">상대 팀</span>을 찾아보세요
      </AuthHeader>
      <div className="page-body">
        {notice && <p role="status">{notice}</p>}
        <form className="form" noValidate onSubmit={handleSubmit}>
          <TextField label="이메일" name="email" type="email" autoComplete="email" error={errors.email} />
          <TextField
            label="비밀번호"
            name="password"
            type="password"
            autoComplete="current-password"
            error={errors.password}
          />
          {login.isError && (
            <p role="alert" className="alert">
              {login.error.message}
            </p>
          )}
          <button type="submit" disabled={login.isPending}>
            로그인
          </button>
        </form>
        <p className="auth-switch">
          계정이 없다면 <Link to="/signup">회원가입</Link>
        </p>
      </div>
    </>
  )
}
