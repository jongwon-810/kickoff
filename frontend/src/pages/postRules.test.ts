import { makePost } from '../test/postFixtures'
import {
  DEFAULT_DURATION,
  DURATION_OPTIONS,
  durationLabel,
  formatMatchDate,
  agendaDay,
  groupPostsByDay,
  mannerChip,
  recordChip,
  recordWarning,
  relativeDayLabel,
  teamInitial,
  NOTE_MAX,
  validatePostForm,
  type PostFormValues,
  FEE_LABELS,
  formatDuration,
  formatMannerScore,
  formatMatchParts,
  formatMatchRange,
  formatMatchWhen,
  formatMatchTime,
  kstDays,
  fromKstInputs,
  SORT_LABELS,
  toKstInputs,
  FEE_HINTS,
  groupMyPosts,
  receivedSummary,
  previewSummary,
  stepDuration,
} from './postRules'

describe('모집글 표시와 입력 규칙', () => {
  it('일시는 한국 시간으로 "월/일 요일 시각"이다', () => {
    // 2026-12-06은 일요일이다.
    expect(formatMatchTime('2026-12-05T21:00:00Z')).toBe('12/6 일 06:00')
    expect(formatMatchTime('2026-12-06T14:59:00Z')).toBe('12/6 일 23:59')
    expect(formatMatchTime('2026-12-06T15:00:00Z')).toBe('12/7 월 00:00')
  })

  it('진행 시간은 시작과 끝 시각으로 보여 준다', () => {
    expect(formatDuration('2026-12-05T21:00:00Z', 120)).toBe('06:00 – 08:00')
    expect(formatDuration('2026-12-06T14:00:00Z', 150)).toBe('23:00 – 01:30')
  })

  it('목록에는 날짜와 함께 "시작 – 끝"으로 보여 준다', () => {
    expect(formatMatchRange('2026-12-05T21:00:00Z', 120)).toBe('12/6 일 06:00 – 08:00')
    expect(formatMatchRange('2026-12-06T14:00:00Z', 150)).toBe('12/6 일 23:00 – 01:30')
  })

  it('매너 점수는 소수 한 자리이고, 평가가 없으면 안내한다', () => {
    expect(formatMannerScore(null)).toBe('평가 없음')
    expect(formatMannerScore(4.6)).toBe('4.6')
    expect(formatMannerScore(4.67)).toBe('4.7')
    expect(formatMannerScore(5)).toBe('5.0')
  })

  it('한국 시간 날짜와 시각 입력은 UTC 시각으로 바뀐다', () => {
    expect(fromKstInputs('2026-12-06', '06:00')).toBe('2026-12-05T21:00:00.000Z')
    expect(fromKstInputs('2026-12-06', '00:00')).toBe('2026-12-05T15:00:00.000Z')
    expect(fromKstInputs('2026-01-01', '08:30')).toBe('2025-12-31T23:30:00.000Z')
  })

  it('UTC 시각은 한국 시간 날짜와 시각 입력값으로 돌아온다', () => {
    expect(toKstInputs('2026-12-05T21:00:00Z')).toEqual({ date: '2026-12-06', time: '06:00' })
    expect(toKstInputs('2025-12-31T23:30:00Z')).toEqual({ date: '2026-01-01', time: '08:30' })
  })

  it('진행 시간은 60~180분 30분 단위이고 비용 분담과 정렬에는 이름이 있다', () => {
    expect(DURATION_OPTIONS).toEqual([60, 90, 120, 150, 180])
    expect(FEE_LABELS).toEqual({
      SPLIT: '반반',
      HOST: '주최 팀 부담',
      GUEST: '신청 팀 부담',
      NEGOTIABLE: '협의',
    })
    expect(SORT_LABELS).toEqual({ TIME: '시간순', DISTANCE: '거리순', MANNER: '매너 점수순' })
  })
})

describe('진행 시간 표시', () => {
  it('분을 시간과 분으로 읽기 쉽게 보여 준다', () => {
    expect(DURATION_OPTIONS.map(durationLabel)).toEqual(['1시간', '1시간 30분', '2시간', '2시간 30분', '3시간'])
  })
})

describe('모집글 입력 검사', () => {
  const NOW = new Date('2026-12-04T03:00:00Z')
  const valid: PostFormValues = {
    hostTeamId: 10,
    date: '2026-12-06',
    time: '06:00',
    durationMin: DEFAULT_DURATION,
    stadiumId: 100,
    feePolicy: 'NEGOTIABLE',
    note: '',
  }
  const check = (changes: Partial<PostFormValues>) => validatePostForm({ ...valid, ...changes }, NOW)

  it('빠진 곳이 없으면 오류가 없다', () => {
    expect(check({})).toEqual({})
  })

  it('팀과 구장은 꼭 골라야 한다', () => {
    expect(check({ hostTeamId: null })).toEqual({ hostTeamId: '팀을 골라 주세요.' })
    expect(check({ stadiumId: null })).toEqual({ stadium: '구장을 골라 주세요.' })
  })

  it('날짜와 시각은 둘 다 있어야 한다', () => {
    expect(check({ date: '' })).toEqual({ matchAt: '날짜와 시간을 정해 주세요.' })
    expect(check({ time: '' })).toEqual({ matchAt: '날짜와 시간을 정해 주세요.' })
  })

  it('지금보다 뒤여야 한다(한국 시간 기준)', () => {
    // NOW는 2026-12-04 12:00 KST.
    expect(check({ date: '2026-12-04', time: '11:59' })).toEqual({ matchAt: '지난 시간은 고를 수 없어요.' })
    expect(check({ date: '2026-12-04', time: '12:00' })).toEqual({ matchAt: '지난 시간은 고를 수 없어요.' })
    expect(check({ date: '2026-12-04', time: '12:01' })).toEqual({})
  })

  it('메모는 앞뒤 공백을 빼고 200자까지다', () => {
    expect(NOTE_MAX).toBe(200)
    expect(check({ note: `  ${'가'.repeat(200)}  ` })).toEqual({})
    expect(check({ note: '가'.repeat(201) })).toEqual({ note: '메모는 200자까지 쓸 수 있어요.' })
  })
})

describe('날짜 줄', () => {
  it('오늘(한국 시간)부터 하루씩 이어진다', () => {
    // 협정 세계시로는 12/4 16:00이지만 한국은 이미 12/5 01:00이다.
    const days = kstDays(new Date('2026-12-04T16:00:00Z'), 3)

    expect(days).toEqual([
      { date: '2026-12-05', month: 12, day: 5, weekday: '토' },
      { date: '2026-12-06', month: 12, day: 6, weekday: '일' },
      { date: '2026-12-07', month: 12, day: 7, weekday: '월' },
    ])
  })

  it('달과 해가 바뀌어도 이어진다', () => {
    const days = kstDays(new Date('2026-12-30T00:00:00Z'), 4)

    expect(days.map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(days[2]).toEqual({ date: '2027-01-01', month: 1, day: 1, weekday: '금' })
  })
})


describe('모집 목록 카드 규칙', () => {
  it('팀 이니셜은 FC를 뺀 첫 글자이고, 남는 글자가 없으면 이름의 첫 글자다', () => {
    expect(teamInitial('FC 번개')).toBe('번')
    expect(teamInitial('번개FC')).toBe('번')
    expect(teamInitial('새벽FC')).toBe('새')
    expect(teamInitial('  fc 번개')).toBe('번')
    expect(teamInitial('Alpha FC')).toBe('A')
    expect(teamInitial('FC')).toBe('F')
    expect(teamInitial('')).toBe('')
  })

  it('상대일은 한국 시간 날짜로 센다', () => {
    const now = new Date('2026-12-08T03:00:00Z') // 한국 12/8 12:00
    expect(relativeDayLabel('2026-12-08T14:59:00Z', now)).toBe('오늘') // 한국 23:59
    expect(relativeDayLabel('2026-12-08T15:00:00Z', now)).toBe('내일') // 한국 12/9 00:00
    expect(relativeDayLabel('2026-12-10T01:00:00Z', now)).toBe('모레')
    expect(relativeDayLabel('2026-12-13T00:00:00Z', now)).toBe('D-5')
    expect(relativeDayLabel('2026-12-07T01:00:00Z', now)).toBe('')
  })

  it('자정 직전에 봐도 다음 날 0시 글은 내일이다', () => {
    const now = new Date('2026-12-08T14:59:00Z') // 한국 12/8 23:59
    expect(relativeDayLabel('2026-12-08T15:00:00Z', now)).toBe('내일')
    expect(relativeDayLabel('2026-12-08T14:00:00Z', now)).toBe('오늘')
  })

  it('날짜는 "12월 9일 수요일"로 보여 준다', () => {
    expect(formatMatchDate('2026-12-09T05:08:00Z')).toBe('12월 9일 수요일')
  })

  it('같은 날 이어진 글끼리 묶고 순서를 지킨다', () => {
    const a = makePost({ id: 1, matchAt: '2026-12-09T05:00:00Z' })
    const b = makePost({ id: 2, matchAt: '2026-12-09T08:00:00Z' })
    const c = makePost({ id: 3, matchAt: '2026-12-13T00:00:00Z' })

    const groups = groupPostsByDay([a, b, c])

    expect(groups.map((group) => group.label)).toEqual(['12월 9일 수요일', '12월 13일 일요일'])
    expect(groups[0].posts.map((post) => post.id)).toEqual([1, 2])
    expect(groupPostsByDay([a, c, b]).map((group) => group.posts.map((post) => post.id))).toEqual([[1], [3], [2]])
    expect(groupPostsByDay([])).toEqual([])
  })

  it('매너 칩과 기록 칩', () => {
    expect(mannerChip(4.6)).toBe('매너 4.6')
    expect(mannerChip(null)).toBe('매너 평가 전')
    expect(recordChip({ noShowCount: 0, lateCancelCount: 0 })).toEqual({ text: '노쇼·당일 취소 없음', warn: false })
    expect(recordChip({ noShowCount: 1, lateCancelCount: 0 })).toEqual({ text: '노쇼 1 · 당일 취소 0', warn: true })
    expect(recordChip({ noShowCount: 0, lateCancelCount: 2 })).toEqual({ text: '노쇼 0 · 당일 취소 2', warn: true })
  })
})

describe('글쓰기 폼 규칙', () => {
  it('진행 시간은 30분씩 오르내리고 60~180분을 넘지 않는다', () => {
    expect(stepDuration(120, 1)).toBe(150)
    expect(stepDuration(150, -1)).toBe(120)
    expect(stepDuration(60, -1)).toBe(60)
    expect(stepDuration(180, 1)).toBe(180)
  })

  it('비용 정책마다 설명이 있다', () => {
    for (const policy of Object.keys(FEE_LABELS) as (keyof typeof FEE_LABELS)[]) {
      expect(FEE_HINTS[policy]).not.toBe('')
    }
    expect(FEE_HINTS.SPLIT).toBe('비용을 두 팀이 똑같이 나눠요.')
  })

  it('입력한 날짜와 시간으로 미리보기 문구를 만든다', () => {
    expect(previewSummary({ date: '2026-12-13', time: '06:00', durationMin: 120 })).toEqual({
      dateLabel: '12월 13일 일요일',
      start: '06:00',
      end: '08:00',
    })
  })

  it('날짜나 시간이 비면 미리보기가 없다', () => {
    expect(previewSummary({ date: '', time: '06:00', durationMin: 120 })).toBeNull()
    expect(previewSummary({ date: '2026-12-13', time: '', durationMin: 120 })).toBeNull()
  })

  it('자정을 넘기면 끝 시각은 다음 날 시각 그대로다', () => {
    expect(previewSummary({ date: '2026-12-13', time: '23:00', durationMin: 120 })?.end).toBe('01:00')
  })
})

describe('우리 팀 글 목록 규칙', () => {
  const teamPost = (id: number, matchAt: string, status: 'OPEN' | 'CLOSED' | 'EXPIRED' | 'CANCELED' = 'OPEN') => ({
    ...makePost({ id, matchAt, status }),
    requestCount: 0,
    pendingCount: 0,
  })

  it('모집 중은 시작이 이른 순, 마감은 최근에 시작한 순으로 묶고 그 밖의 글은 뺀다', () => {
    const grouped = groupMyPosts([
      teamPost(1, '2026-12-12T03:00:00Z'),
      teamPost(2, '2026-12-10T03:00:00Z'),
      teamPost(3, '2026-12-01T03:00:00Z', 'CLOSED'),
      teamPost(4, '2026-12-05T03:00:00Z', 'CLOSED'),
      teamPost(5, '2026-12-06T03:00:00Z', 'EXPIRED'),
    ])

    expect(grouped.open.map((post) => post.id)).toEqual([2, 1])
    expect(grouped.closed.map((post) => post.id)).toEqual([4, 3])
  })

  it('받은 신청 줄은 답하지 않은 신청을 먼저 말하고, 전부 답했으면 받은 수와 글의 상태를 말한다', () => {
    expect(receivedSummary({ status: 'OPEN', requestCount: 3, pendingCount: 2 })).toEqual({
      kind: 'pending',
      title: '답하지 않은 신청 2건',
      note: '총 3건',
    })
    expect(receivedSummary({ status: 'OPEN', requestCount: 2, pendingCount: 2 }).note).toBeNull()
    expect(receivedSummary({ status: 'OPEN', requestCount: 2, pendingCount: 0 })).toEqual({
      kind: 'received',
      title: '받은 신청 2건',
      note: '기다리는 중',
    })
    expect(receivedSummary({ status: 'CLOSED', requestCount: 2, pendingCount: 0 }).note).toBe('경기 확정')
  })

  it('받은 신청이 없으면 링크 없이 안내만 한다', () => {
    expect(receivedSummary({ status: 'OPEN', requestCount: 0, pendingCount: 0 })).toEqual({
      kind: 'none',
      title: '아직 받은 신청이 없어요',
      note: null,
    })
    expect(receivedSummary({ status: 'CLOSED', requestCount: 0, pendingCount: 0 }).title).toBe('받은 신청이 없었어요')
  })
})

describe('카드의 날짜 표기', () => {
  it('날짜 열은 "12/6 일"과 "06:00" 두 줄이다(한국 시간)', () => {
    expect(formatMatchParts('2026-12-05T21:00:00Z')).toEqual({ date: '12/6 일', time: '06:00' })
    expect(formatMatchParts('2026-12-10T01:00:00Z')).toEqual({ date: '12/10 목', time: '10:00' })
  })

  it('"12월 6일 (일) 06:00"이고, 진행 시간을 주면 끝 시각이 붙는다', () => {
    expect(formatMatchWhen('2026-12-05T21:00:00Z')).toBe('12월 6일 (일) 06:00')
    expect(formatMatchWhen('2026-12-05T21:00:00Z', 120)).toBe('12월 6일 (일) 06:00 – 08:00')
    expect(formatMatchWhen('2026-12-06T14:00:00Z', 150)).toBe('12월 6일 (일) 23:00 – 01:30')
  })
})

describe('모집글 일정표', () => {
  const now = new Date('2026-12-26T03:00:00Z')

  it('날짜 칸은 한국 날짜이고, 가까운 날에만 표시를 붙인다', () => {
    // 한국 12/27 00:00
    expect(agendaDay('2026-12-26T15:00:00Z', now)).toEqual({ weekday: '일', day: '27', month: null, near: '내일' })
    expect(agendaDay('2026-12-30T03:00:00Z', now)).toEqual({ weekday: '수', day: '30', month: null, near: null })
  })

  it('이번 달이 아니면 달을 함께 보여 준다', () => {
    // 한국 1/1 00:00, UTC로는 아직 12월
    expect(agendaDay('2026-12-31T15:00:00Z', now)).toEqual({ weekday: '금', day: '1', month: '1월', near: null })
  })

  it('노쇼·당일 취소는 있는 것만 적는다', () => {
    expect(recordWarning({ noShowCount: 0, lateCancelCount: 0 })).toBeNull()
    expect(recordWarning({ noShowCount: 1, lateCancelCount: 0 })).toBe('노쇼 1회')
    expect(recordWarning({ noShowCount: 1, lateCancelCount: 2 })).toBe('노쇼 1회 · 당일 취소 2회')
  })
})
