import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { useLogin, useSignup } from '../api/auth'
import { AuthHeader } from '../components/AuthHeader'
import { TextField } from '../components/TextField'
import { emailError, nicknameError, passwordError, phoneError } from './memberRules'

type Errors = { email?: string; password?: string; nickname?: string; phone?: string }

export function SignupPage() {
  const signup = useSignup()
  const login = useLogin()
  const navigate = useNavigate()
  const [errors, setErrors] = useState<Errors>({})

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const input = {
      email: String(form.get('email')),
      password: String(form.get('password')),
      nickname: String(form.get('nickname')),
      phone: String(form.get('phone')),
    }
    const nextErrors = {
      email: emailError(input.email),
      password: passwordError(input.password),
      nickname: nicknameError(input.nickname),
      phone: phoneError(input.phone),
    }
    setErrors(nextErrors)
    signup.reset()
    if (Object.values(nextErrors).some(Boolean)) {
      return
    }

    try {
      await signup.mutateAsync(input)
    } catch {
      return // 실패 이유는 signup.error로 보여준다.
    }
    try {
      // 성공한 뒤의 이동은 GuestOnly가 한다.
      await login.mutateAsync({ email: input.email, password: input.password })
    } catch {
      navigate('/login', { state: { notice: '가입했습니다. 로그인해 주세요.' } })
    }
  }

  return (
    <>
      <AuthHeader>
        가입하고 <br />
        <span className="highlight">상대 팀</span>을 만나보세요
      </AuthHeader>
      <div className="page-body">
        <form className="form" noValidate onSubmit={handleSubmit}>
          <TextField label="이메일" name="email" type="email" autoComplete="email" error={errors.email} />
          <TextField
            label="비밀번호"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="8자 이상"
            error={errors.password}
          />
          <TextField label="닉네임" name="nickname" autoComplete="nickname" error={errors.nickname} />
          <TextField
            label="전화번호 (선택)"
            name="phone"
            type="tel"
            autoComplete="tel"
            error={errors.phone}
          />
          {signup.isError && (
            <p role="alert" className="alert">
              {signup.error.message}
            </p>
          )}
          <button type="submit" disabled={signup.isPending || login.isPending}>
            가입하기
          </button>
        </form>
      </div>
    </>
  )
}
