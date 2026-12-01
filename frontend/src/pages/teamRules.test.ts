import { SEOUL_DISTRICTS, teamNameError } from './teamRules'

// 서버의 CreateTeamRequest, Regions와 같은 경계를 확인한다.
describe('팀 입력 규칙', () => {
  it('팀 이름은 앞뒤 공백을 빼고 2~20자', () => {
    expect(teamNameError('FC 번개')).toBeUndefined()
    expect(teamNameError(` ${'가'.repeat(20)} `)).toBeUndefined()
    expect(teamNameError(' 가 ')).toBe('팀 이름은 2~20자로 입력해 주세요.')
    expect(teamNameError('가'.repeat(21))).toBe('팀 이름은 2~20자로 입력해 주세요.')
  })

  it('지역은 서울 25개 구', () => {
    expect(SEOUL_DISTRICTS).toHaveLength(25)
    expect(SEOUL_DISTRICTS).toContain('마포구')
  })
})
