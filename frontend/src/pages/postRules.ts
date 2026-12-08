// 모집글 입력 규칙과 표시 이름. 서버(post/dto, post/domain)와 같게 유지한다.
import type { FeePolicy, PostSort } from '../api/post'
import type { SkillLevel } from '../api/team'

export const FEE_LABELS: Record<FeePolicy, string> = {
  SPLIT: '반반',
  HOST: '주최 팀 부담',
  GUEST: '신청 팀 부담',
  NEGOTIABLE: '협의',
}

export const SORT_LABELS: Record<PostSort, string> = {
  TIME: '시간순',
  DISTANCE: '거리순',
  MANNER: '매너 점수순',
}

/** 진행 시간(분). 서버는 60~180분, 30분 단위만 받는다. */
export const DURATION_OPTIONS = [60, 90, 120, 150, 180]
export const DEFAULT_DURATION = 120

/** 한국은 일광 절약 시간이 없어 UTC+9로 고정이다. */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000
const WEEKDAYS = '일월화수목금토'

const pad = (value: number) => String(value).padStart(2, '0')

/** 한국 시간으로 옮겨 UTC 접근자로 읽을 수 있게 한 시각. */
function kst(iso: string) {
  return new Date(Date.parse(iso) + KST_OFFSET_MS)
}

function clock(date: Date) {
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
}

/** "12/6 일 06:00" (한국 시간). */
export function formatMatchTime(iso: string) {
  const date = kst(iso)
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()} ${WEEKDAYS[date.getUTCDay()]} ${clock(date)}`
}

/** 카드의 날짜 블록. `{ day: '6', caption: '12월 일' }` (한국 시간). */
export function formatMatchDay(iso: string) {
  const date = kst(iso)
  return { day: String(date.getUTCDate()), caption: `${date.getUTCMonth() + 1}월 ${WEEKDAYS[date.getUTCDay()]}` }
}

/** "06:00 – 08:00" (한국 시간). 자정을 넘으면 끝 시각이 다음 날 시각이다. */
export function formatDuration(startIso: string, durationMin: number) {
  const start = kst(startIso)
  const end = new Date(start.getTime() + durationMin * 60 * 1000)
  return `${clock(start)} – ${clock(end)}`
}

/** "12/6 일 06:00 – 08:00". 목록과 상세가 같은 모양으로 보여 준다. */
export function formatMatchRange(startIso: string, durationMin: number) {
  return `${formatMatchTime(startIso)} – ${formatDuration(startIso, durationMin).split(' – ')[1]}`
}

/** 매너 점수는 소수 한 자리. 평가가 없으면 안내 문구. */
export function formatMannerScore(score: number | null) {
  return score === null ? '평가 없음' : score.toFixed(1)
}

/** 한국 시간 날짜("2026-12-06")와 시각("06:00") 입력을 UTC ISO 시각으로 바꾼다. */
export function fromKstInputs(date: string, time: string) {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - KST_OFFSET_MS).toISOString()
}

/** UTC ISO 시각을 한국 시간 날짜·시각 입력값으로 바꾼다(수정 화면의 처음 값). */
export function toKstInputs(iso: string) {
  const date = kst(iso)
  return {
    date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
    time: clock(date),
  }
}

/** 메모 최대 길이. 서버와 같다. */
export const NOTE_MAX = 200

/** 진행 시간 선택지에 보여 줄 이름. */
export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`
}

/** 작성·수정 폼의 입력값. 날짜와 시각은 한국 시간이다. */
export type PostFormValues = {
  hostTeamId: number | null
  date: string
  time: string
  durationMin: number
  stadiumId: number | null
  feePolicy: FeePolicy
  note: string
}

export type PostFormErrors = { hostTeamId?: string; matchAt?: string; stadium?: string; note?: string }

/** 폼을 서버에 보내도 되는지 본다. 서버 검사와 같은 기준으로, 보내기 전에 알려 주는 용도다. */
export function validatePostForm(values: PostFormValues, now: Date = new Date()): PostFormErrors {
  const errors: PostFormErrors = {}
  if (values.hostTeamId === null) {
    errors.hostTeamId = '팀을 골라 주세요.'
  }
  if (!values.date || !values.time) {
    errors.matchAt = '날짜와 시간을 정해 주세요.'
  } else if (Date.parse(fromKstInputs(values.date, values.time)) <= now.getTime()) {
    errors.matchAt = '지난 시간은 고를 수 없어요.'
  }
  if (values.stadiumId === null) {
    errors.stadium = '구장을 골라 주세요.'
  }
  if (values.note.trim().length > NOTE_MAX) {
    errors.note = `메모는 ${NOTE_MAX}자까지 쓸 수 있어요.`
  }
  return errors
}

/** 날짜 줄에 보여 줄 하루. date는 서버에 보내는 "yyyy-MM-dd"(한국 시간). */
export type KstDay = { date: string; month: number; day: number; weekday: string }

/** 오늘(한국 시간)부터 count일. */
export function kstDays(now: Date, count: number): KstDay[] {
  const start = kst(now.toISOString())
  const base = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())
  return Array.from({ length: count }, (_, offset) => {
    const day = new Date(base + offset * 24 * 60 * 60 * 1000)
    const month = day.getUTCMonth() + 1
    return {
      date: `${day.getUTCFullYear()}-${pad(month)}-${pad(day.getUTCDate())}`,
      month,
      day: day.getUTCDate(),
      weekday: WEEKDAYS[day.getUTCDay()],
    }
  })
}

/** 필터 버튼 아래에서 고르는 조건(날짜는 날짜 줄이 따로 든다). */
export type FilterState = { region: string; skillLevel: SkillLevel | ''; sort: PostSort }
export const DEFAULT_FILTER: FilterState = { region: '', skillLevel: '', sort: 'TIME' }

/** 처음과 다르게 정해 둔 조건의 수. 필터 버튼에 보여 준다. */
export function activeFilterCount(filter: FilterState) {
  return (
    (filter.region ? 1 : 0) + (filter.skillLevel ? 1 : 0) + (filter.sort !== DEFAULT_FILTER.sort ? 1 : 0)
  )
}
