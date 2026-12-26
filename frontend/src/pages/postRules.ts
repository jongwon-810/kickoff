// 모집글 입력 규칙과 표시 이름. 서버(post/dto, post/domain)와 같게 유지한다.
import type { FeePolicy, Post, PostHost, PostSort, TeamPost } from '../api/post'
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

/** 카드 왼쪽 날짜 열의 두 줄. `{ date: '12/6 일', time: '06:00' }` (한국 시간). */
export function formatMatchParts(iso: string) {
  const date = kst(iso)
  return { date: `${date.getUTCMonth() + 1}/${date.getUTCDate()} ${WEEKDAYS[date.getUTCDay()]}`, time: clock(date) }
}

/** "12월 13일 (일) 17:00"(한국 시간). 진행 시간을 주면 "12월 13일 (일) 17:00 – 19:00". */
export function formatMatchWhen(iso: string, durationMin?: number) {
  const date = kst(iso)
  const day = `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 (${WEEKDAYS[date.getUTCDay()]}) ${clock(date)}`
  return durationMin === undefined ? day : `${day} – ${formatDuration(iso, durationMin).split(' – ')[1]}`
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 한국 시간 날짜의 자정(UTC로 표현한 값). 날짜 차이를 셀 때 쓴다. */
function kstMidnight(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/** 팀 이니셜: 이름에서 FC를 빼고 공백을 정리한 첫 글자. 남는 글자가 없으면 이름의 첫 글자. */
export function teamInitial(name: string) {
  const first = (text: string) => Array.from(text.trim())[0] ?? ''
  return first(name.replace(/fc/gi, '')) || first(name)
}

/** 경기가 오늘부터 며칠 뒤인지(한국 시간 날짜 기준): 오늘, 내일, 모레, D-n. 지난 날짜는 빈 문자열. */
export function relativeDayLabel(matchIso: string, now: Date) {
  const days = Math.round((kstMidnight(kst(matchIso)) - kstMidnight(kst(now.toISOString()))) / DAY_MS)
  if (days < 0) return ''
  if (days === 0) return '오늘'
  if (days === 1) return '내일'
  if (days === 2) return '모레'
  return `D-${days}`
}

/** "12월 9일 수요일" (한국 시간). */
export function formatMatchDate(iso: string) {
  const date = kst(iso)
  return `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 ${WEEKDAYS[date.getUTCDay()]}요일`
}

/** 이어진 같은 날(한국 시간)의 글끼리 묶는다. 입력 순서를 그대로 지킨다. */
export function groupPostsByDay(posts: Post[]) {
  const groups: { date: string; label: string; posts: Post[] }[] = []
  for (const post of posts) {
    const { date } = toKstInputs(post.matchAt)
    const last = groups.at(-1)
    if (last && last.date === date) {
      last.posts.push(post)
    } else {
      groups.push({ date, label: formatMatchDate(post.matchAt), posts: [post] })
    }
  }
  return groups
}

/** 일정표 왼쪽의 날짜 칸. 달은 이번 달이 아닐 때만, 가까운 날(오늘·내일·모레)은 표시를 붙인다(한국 시간). */
export function agendaDay(matchIso: string, now: Date) {
  const date = kst(matchIso)
  const today = kst(now.toISOString())
  const sameMonth =
    date.getUTCFullYear() === today.getUTCFullYear() && date.getUTCMonth() === today.getUTCMonth()
  const relative = relativeDayLabel(matchIso, now)
  return {
    weekday: WEEKDAYS[date.getUTCDay()],
    day: String(date.getUTCDate()),
    month: sameMonth ? null : `${date.getUTCMonth() + 1}월`,
    near: relative === '' || relative.startsWith('D-') ? null : relative,
  }
}

/** 카드의 매너 칩 글자. */
export function mannerChip(score: number | null) {
  return score === null ? '매너 평가 전' : `매너 ${score.toFixed(1)}`
}

/** 카드의 기록 칩. 노쇼나 당일 취소가 하나라도 있으면 경고 모양이다. */
export function recordChip(host: Pick<PostHost, 'noShowCount' | 'lateCancelCount'>) {
  if (host.noShowCount === 0 && host.lateCancelCount === 0) {
    return { text: '노쇼·당일 취소 없음', warn: false }
  }
  return { text: `노쇼 ${host.noShowCount} · 당일 취소 ${host.lateCancelCount}`, warn: true }
}

/** 목록에 붙일 경고. 기록이 있는 것만 적고, 하나도 없으면 null이다. */
export function recordWarning(host: Pick<PostHost, 'noShowCount' | 'lateCancelCount'>) {
  const parts = [
    host.noShowCount > 0 ? `노쇼 ${host.noShowCount}회` : null,
    host.lateCancelCount > 0 ? `당일 취소 ${host.lateCancelCount}회` : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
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

/** 진행 시간을 30분 늘리거나 줄인다. 서버 규칙(60~180분)을 넘지 않는다. */
export function stepDuration(minutes: number, delta: 1 | -1) {
  const next = minutes + delta * 30
  return Math.min(Math.max(next, DURATION_OPTIONS[0]), DURATION_OPTIONS[DURATION_OPTIONS.length - 1])
}

/** 비용 분담을 고르면 칩 아래에 보여 줄 한 줄 설명. */
export const FEE_HINTS: Record<FeePolicy, string> = {
  NEGOTIABLE: '만나서 비용을 정해요.',
  SPLIT: '비용을 두 팀이 똑같이 나눠요.',
  HOST: '주최 팀이 비용을 내요.',
  GUEST: '신청한 팀이 비용을 내요.',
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

/** 폼 미리보기 카드에 쓸 날짜 문구와 시각. 날짜나 시간이 비어 있으면 null. */
export function previewSummary(values: Pick<PostFormValues, 'date' | 'time' | 'durationMin'>) {
  if (!values.date || !values.time) return null
  const iso = fromKstInputs(values.date, values.time)
  const [start, end] = formatDuration(iso, values.durationMin).split(' – ')
  return { dateLabel: formatMatchDate(iso), start, end }
}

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
export type FilterState = {
  region: string
  skillLevel: SkillLevel | ''
  sort: PostSort
  /** 우리 팀이 올린 글을 목록에서 뺀다. 우리 팀 글은 따로 탭이 있어 처음에는 뺀다. */
  hideMine: boolean
}
export const DEFAULT_FILTER: FilterState = { region: '', skillLevel: '', sort: 'TIME', hideMine: true }

/** 처음과 다르게 정해 둔 조건의 수. 필터 버튼에 보여 준다. */
export function activeFilterCount(filter: FilterState) {
  return (
    (filter.region ? 1 : 0) +
    (filter.skillLevel ? 1 : 0) +
    (filter.sort !== DEFAULT_FILTER.sort ? 1 : 0) +
    (filter.hideMine !== DEFAULT_FILTER.hideMine ? 1 : 0)
  )
}

/** 우리 팀 글 목록의 묶음. 모집 중은 시작이 이른 순, 마감은 최근에 시작한 순. */
export function groupMyPosts(posts: TeamPost[]) {
  const byTime = (a: TeamPost, b: TeamPost) => Date.parse(a.matchAt) - Date.parse(b.matchAt) || a.id - b.id
  return {
    open: posts.filter((post) => post.status === 'OPEN').sort(byTime),
    closed: posts.filter((post) => post.status === 'CLOSED').sort((a, b) => byTime(b, a)),
  }
}

/** 우리 팀 글 카드의 아래 줄. 답하지 않은 신청이 있으면 그것이 먼저 눈에 띄고, 없으면 글의 상태를 말한다. */
export function receivedSummary(post: Pick<TeamPost, 'status' | 'requestCount' | 'pendingCount'>) {
  const { status, requestCount, pendingCount } = post
  if (pendingCount > 0) {
    return {
      kind: 'pending' as const,
      title: `답하지 않은 신청 ${pendingCount}건`,
      note: requestCount > pendingCount ? `총 ${requestCount}건` : null,
    }
  }
  if (requestCount > 0) {
    return {
      kind: 'received' as const,
      title: `받은 신청 ${requestCount}건`,
      note: status === 'OPEN' ? '기다리는 중' : '경기 확정',
    }
  }
  return {
    kind: 'none' as const,
    title: status === 'OPEN' ? '아직 받은 신청이 없어요' : '받은 신청이 없었어요',
    note: null,
  }
}
