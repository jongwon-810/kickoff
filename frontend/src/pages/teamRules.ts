// 팀 입력 규칙과 표시 이름. 서버(team/dto, team/domain/Regions)와 같게 유지한다.
import type { SkillLevel, TeamRole } from '../api/team'

/** 서버가 받는 지역은 "서울 " + 구 이름이다. */
export const SEOUL_DISTRICTS = [
  '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구',
  '도봉구', '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구',
  '영등포구', '동작구', '관악구', '서초구', '강남구', '송파구', '강동구',
] as const

export const SKILL_LABELS: Record<SkillLevel, string> = {
  BEGINNER: '초급',
  INTERMEDIATE: '중급',
  ADVANCED: '상급',
}

export const ROLE_LABELS: Record<TeamRole, string> = {
  LEADER: '팀장',
  MANAGER: '운영진',
  MEMBER: '멤버',
}

export function teamNameError(value: string) {
  const { length } = value.trim()
  return length >= 2 && length <= 20 ? undefined : '팀 이름은 2~20자로 입력해 주세요.'
}

type TeamFormErrors = { name?: string; region?: string; skillLevel?: string }

/** 팀 만들기·수정 폼의 값을 읽고 검사한다. 이름은 앞뒤 공백을 뺀다. */
export function readTeamForm(form: FormData) {
  const name = String(form.get('name') ?? '').trim()
  const region = String(form.get('region') ?? '')
  const skillLevel = String(form.get('skillLevel') ?? '')
  const errors: TeamFormErrors = {}
  const nameProblem = teamNameError(name)
  if (nameProblem) errors.name = nameProblem
  if (!region) errors.region = '지역을 골라 주세요.'
  if (!skillLevel) errors.skillLevel = '실력을 골라 주세요.'
  return { values: { name, region, skillLevel: skillLevel as SkillLevel | '' }, errors }
}
