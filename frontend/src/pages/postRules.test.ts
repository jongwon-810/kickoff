import {
  DEFAULT_DURATION,
  DURATION_OPTIONS,
  durationLabel,
  NOTE_MAX,
  validatePostForm,
  type PostFormValues,
  FEE_LABELS,
  formatDuration,
  formatMannerScore,
  formatMatchRange,
  formatMatchTime,
  kstDays,
  fromKstInputs,
  SORT_LABELS,
  toKstInputs,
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

