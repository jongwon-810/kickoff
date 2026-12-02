import { readTeamForm, SEOUL_DISTRICTS, teamNameError } from './teamRules'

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

describe('팀 입력 읽기', () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData()
    Object.entries(values).forEach(([key, value]) => data.set(key, value))
    return data
  }

  it('정상 값은 오류가 없고 이름은 앞뒤 공백을 뺀다', () => {
    const { values, errors } = readTeamForm(
      form({ name: ' FC 번개 ', region: '서울 마포구', skillLevel: 'INTERMEDIATE' }),
    )

    expect(values).toEqual({ name: 'FC 번개', region: '서울 마포구', skillLevel: 'INTERMEDIATE' })
    expect(errors).toEqual({})
  })

  it.each([' 가 ', '가'.repeat(21)])('이름 %s는 오류', (name) => {
    const { errors } = readTeamForm(
      form({ name, region: '서울 마포구', skillLevel: 'INTERMEDIATE' }),
    )

    expect(errors.name).toBe('팀 이름은 2~20자로 입력해 주세요.')
  })

  it('지역과 실력을 고르지 않으면 오류', () => {
    const { values, errors } = readTeamForm(form({ name: 'FC 번개' }))

    expect(values.region).toBe('')
    expect(values.skillLevel).toBe('')
    expect(errors).toEqual({ region: '지역을 골라 주세요.', skillLevel: '실력을 골라 주세요.' })
  })
})
