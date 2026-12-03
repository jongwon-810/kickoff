import { formatDistance, parseKeyword } from './stadiumRules'

describe('거리 표시', () => {
  it.each([
    [0, '0m'],
    [850, '850m'],
    [999, '999m'],
    [1000, '1km'],
    [1049, '1km'],
    [1050, '1.1km'],
    [1234, '1.2km'],
    [19950, '20km'],
  ])('%i미터는 %s', (meters, expected) => {
    expect(formatDistance(meters)).toBe(expected)
  })
})

describe('검색어', () => {
  it('앞뒤 공백을 지운다', () => {
    expect(parseKeyword('  잠실 ')).toBe('잠실')
  })

  it.each(['', '   '])('비었으면 쓸 수 없다: "%s"', (input) => {
    expect(parseKeyword(input)).toBeNull()
  })

  it('30자까지 쓸 수 있다', () => {
    expect(parseKeyword('가'.repeat(30))).toBe('가'.repeat(30))
    expect(parseKeyword('가'.repeat(31))).toBeNull()
  })

  it('이모지처럼 두 칸을 차지하는 글자도 한 글자로 센다', () => {
    expect(parseKeyword('⚽'.repeat(30))).not.toBeNull()
    expect(parseKeyword('😀'.repeat(30))).not.toBeNull()
    expect(parseKeyword('😀'.repeat(31))).toBeNull()
  })
})
