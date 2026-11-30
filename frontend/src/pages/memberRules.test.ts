import { emailError, nicknameError, passwordError, phoneError } from './memberRules'

// 서버의 SignupRequest, UpdateMemberRequest와 같은 경계를 확인한다.
describe('입력 규칙', () => {
  it('이메일', () => {
    expect(emailError('kim@example.com')).toBeUndefined()
    expect(emailError('kim')).toBe('이메일을 입력해 주세요.')
    expect(emailError('')).toBe('이메일을 입력해 주세요.')
  })

  it('비밀번호는 8자 이상, 72바이트 이하', () => {
    expect(passwordError('a'.repeat(8))).toBeUndefined()
    expect(passwordError('a'.repeat(72))).toBeUndefined()
    expect(passwordError('가'.repeat(24))).toBeUndefined()
    expect(passwordError('a'.repeat(73))).toBe('비밀번호가 너무 깁니다.')
  })

  it('닉네임은 앞뒤 공백을 빼고 2~20자', () => {
    expect(nicknameError('가나')).toBeUndefined()
    expect(nicknameError(` ${'가'.repeat(20)} `)).toBeUndefined()
    expect(nicknameError(' 가 ')).toBe('닉네임은 2~20자로 입력해 주세요.')
    expect(nicknameError('가'.repeat(21))).toBe('닉네임은 2~20자로 입력해 주세요.')
  })

  it('전화번호는 선택이고 공백과 하이픈을 허용한다', () => {
    expect(phoneError('')).toBeUndefined()
    expect(phoneError('  ')).toBeUndefined()
    expect(phoneError('010 1234-5678')).toBeUndefined()
    expect(phoneError('0111234567')).toBeUndefined()
    expect(phoneError('01012')).toBe('휴대전화 번호를 확인해 주세요.')
  })
})
