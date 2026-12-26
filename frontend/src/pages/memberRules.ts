// 회원 입력 규칙. 서버(member/dto)와 같게 유지한다. 통과하면 undefined.

const MIN_PASSWORD_LENGTH = 8
/** BCrypt는 72바이트까지만 처리한다. 한글은 한 글자가 3바이트다. */
const MAX_PASSWORD_BYTES = 72
/** 국내 휴대전화 번호(공백·하이픈 없이). */
const PHONE_PATTERN = /^01[016789]\d{7,8}$/

export function emailError(value: string) {
  return value.includes('@') ? undefined : '이메일을 입력해 주세요.'
}

export function passwordError(value: string) {
  if (value.length < MIN_PASSWORD_LENGTH) {
    return '비밀번호는 8자 이상이어야 합니다.'
  }
  if (new TextEncoder().encode(value).length > MAX_PASSWORD_BYTES) {
    return '비밀번호가 너무 깁니다.'
  }
  return undefined
}

export function nicknameError(value: string) {
  const { length } = value.trim()
  return length >= 2 && length <= 20 ? undefined : '닉네임은 2~20자로 입력해 주세요.'
}

/** 선택 항목이라 비워 둘 수 있다. "-"처럼 기호만 있는 값은 빈 값으로 보지 않는다. */
export function phoneError(value: string) {
  if (value.trim() === '' || PHONE_PATTERN.test(value.replace(/[\s-]/g, ''))) {
    return undefined
  }
  return '휴대전화 번호를 확인해 주세요.'
}

/** 숫자만 담긴 휴대전화 번호를 "010-1234-5678"로 띄운다. 자릿수가 다르면 그대로 둔다. */
export function formatPhone(phone: string) {
  return phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')
}
