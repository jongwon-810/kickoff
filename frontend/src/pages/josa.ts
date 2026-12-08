// 팀 이름 뒤에 붙는 조사. 이름은 한글, 영문(FC), 숫자가 섞여 있어 읽는 소리를 기준으로 받침을 따진다.

/** 숫자를 읽을 때 받침이 있는 것: 영 일 삼 육 칠 팔. */
const DIGITS_WITH_FINAL = '013678'

/** 영문 글자를 읽을 때 받침이 있는 것: 엘 엠 엔 알. */
const LETTERS_WITH_FINAL = 'LMNR'

/** 마지막 글자를 읽을 때 받침이 있는지. 글자가 아니면(기호 등) 없는 것으로 본다. */
export function hasFinalConsonant(word: string): boolean {
  const last = Array.from(word.trimEnd()).at(-1) ?? ''
  const code = last.codePointAt(0) ?? 0
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0
  if (/[0-9]/.test(last)) return DIGITS_WITH_FINAL.includes(last)
  if (/[a-z]/i.test(last)) return LETTERS_WITH_FINAL.includes(last.toUpperCase())
  return false
}

/** "야간FC" → "가", "천둥" → "이". 이름은 붙이지 않고 조사만 돌려준다. */
export function iGa(word: string): string {
  return hasFinalConsonant(word) ? '이' : '가'
}

/** "야간FC" → "와", "천둥" → "과". */
export function waGwa(word: string): string {
  return hasFinalConsonant(word) ? '과' : '와'
}
