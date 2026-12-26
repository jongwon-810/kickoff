import { useState } from 'react'
import { kstDays } from '../pages/postRules'

/** 보여 줄 날짜 수. 오늘부터 이만큼 앞의 글을 날짜로 고른다. */
export const DATE_STRIP_DAYS = 14

type Props = {
  /** 고른 날짜 "yyyy-MM-dd". 비어 있으면 모든 날짜. */
  value: string
  onChange: (date: string) => void
}

/** 오늘부터 이어지는 날짜 줄. 가로로 밀어 넘기고, 같은 날짜를 다시 누르면 풀린다. */
export function DateStrip({ value, onChange }: Props) {
  // 화면이 처음 그려진 시각의 오늘을 쓴다(자정을 넘겨 켜 둔 화면은 새로 열면 바뀐다).
  const [days] = useState(() => kstDays(new Date(), DATE_STRIP_DAYS))

  return (
    <div className="date-strip" role="group" aria-label="날짜">
      <button
        type="button"
        className="date-chip"
        aria-label="모든 날짜"
        aria-pressed={value === ''}
        onClick={() => onChange('')}
      >
        <span aria-hidden="true">날짜</span>
        <strong aria-hidden="true">전체</strong>
      </button>
      {days.map(({ date, month, day, weekday }) => (
        <button
          key={date}
          type="button"
          className="date-chip"
          aria-label={`${month}월 ${day}일 ${weekday}요일`}
          aria-pressed={value === date}
          onClick={() => onChange(value === date ? '' : date)}
        >
          <span aria-hidden="true">{weekday}</span>
          <strong aria-hidden="true">{day}</strong>
        </button>
      ))}
    </div>
  )
}
