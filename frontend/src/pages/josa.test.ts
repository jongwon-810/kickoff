import { describe, expect, it } from 'vitest'
import { hasFinalConsonant, iGa, waGwa } from './josa'

describe('조사', () => {
  it('한글은 마지막 글자의 받침으로 가른다', () => {
    expect(iGa('천둥')).toBe('이')
    expect(iGa('새싹')).toBe('이')
    expect(iGa('마포')).toBe('가')
    expect(waGwa('천둥')).toBe('과')
    expect(waGwa('마포')).toBe('와')
  })

  it('영문은 글자를 읽는 소리로 가른다: FC는 받침이 없고 엘·엠·엔·알은 있다', () => {
    expect(iGa('야간FC')).toBe('가')
    expect(waGwa('야간FC')).toBe('와')
    expect(iGa('야간fc')).toBe('가')
    expect(hasFinalConsonant('REAL')).toBe(true)
    expect(hasFinalConsonant('TEAM')).toBe(true)
    expect(hasFinalConsonant('UNION')).toBe(true)
    expect(hasFinalConsonant('STAR')).toBe(true)
    expect(hasFinalConsonant('LION')).toBe(true)
  })

  it('숫자는 읽는 소리로 가른다: 영·일·삼·육·칠·팔은 받침이 있다', () => {
    for (const digit of ['0', '1', '3', '6', '7', '8']) expect(hasFinalConsonant(`팀${digit}`)).toBe(true)
    for (const digit of ['2', '4', '5', '9']) expect(hasFinalConsonant(`팀 ${digit}`)).toBe(false)
  })

  it('기호나 빈 이름은 받침이 없는 것으로 본다', () => {
    expect(hasFinalConsonant('')).toBe(false)
    expect(hasFinalConsonant('팀!')).toBe(false)
  })
})
