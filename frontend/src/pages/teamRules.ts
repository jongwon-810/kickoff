// 팀 입력 규칙과 표시 이름. 서버(team/dto, team/domain/Regions)와 같게 유지한다.
import type { DayName, GameResult, PlayTime, SkillLevel, TeamRole } from '../api/team'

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

/** 경기 방식. 포메이션은 방식마다 따로 고른다. */
export type FormationMode = 'ELEVEN' | 'SIX'

export const MODE_LABELS: Record<FormationMode, string> = { ELEVEN: '11 vs 11', SIX: '6 vs 6' }

/** 고를 수 있는 포메이션. 서버(team/domain/Formations)와 같게 유지한다. 방식마다 2개까지, 먼저 고른 것이 대표다. */
export const FORMATIONS: Record<FormationMode, string[]> = {
  ELEVEN: ['4-4-2', '4-3-3', '3-5-2'],
  SIX: ['2-2-1', '1-3-1', '2-1-2'],
}
export const MAX_FORMATIONS = 2

/** 선수 배치. 골키퍼부터 공격수까지 줄마다 몇 명인지. */
export function formationRows(formation: string): number[] {
  return [1, ...formation.split('-').map(Number)]
}

/** 수비·미드필더·공격 인원 설명. 줄이 넷이면 가운데 두 줄을 미드필더로 합친다. */
export function formationSummary(formation: string): string {
  const lines = formation.split('-').map(Number)
  const defense = lines[0]
  const attack = lines[lines.length - 1]
  const middle = lines.slice(1, -1).reduce((sum, count) => sum + count, 0)
  return `수비 ${defense} · 미드필더 ${middle} · 공격 ${attack}`
}

/** 월요일부터 순서대로. 요일 선택 칩의 순서다. */
export const DAYS: { value: DayName; label: string }[] = [
  { value: 'MONDAY', label: '월' },
  { value: 'TUESDAY', label: '화' },
  { value: 'WEDNESDAY', label: '수' },
  { value: 'THURSDAY', label: '목' },
  { value: 'FRIDAY', label: '금' },
  { value: 'SATURDAY', label: '토' },
  { value: 'SUNDAY', label: '일' },
]

export const TIMES: { value: PlayTime; label: string }[] = [
  { value: 'DAWN', label: '새벽' },
  { value: 'MORNING', label: '아침' },
  { value: 'DAY', label: '낮' },
  { value: 'EVENING', label: '저녁' },
  { value: 'NIGHT', label: '밤' },
]

/** "토 · 일". 고른 것이 없으면 빈 문자열. 요일은 월~일 순서로 보인다. */
export function formatPlayDays(days: DayName[]): string {
  return DAYS.filter((day) => days.includes(day.value)).map((day) => day.label).join(' · ')
}

export function formatPlayTimes(times: PlayTime[]): string {
  return TIMES.filter((time) => times.includes(time.value)).map((time) => time.label).join(' · ')
}

export const RESULT_LABELS: Record<GameResult, string> = { WIN: '승', DRAW: '무', LOSS: '패' }

/** "12.07". 한국 시간 기준 월.일이다. */
export function formatShortDate(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Seoul',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('month')}.${get('day')}`
}
