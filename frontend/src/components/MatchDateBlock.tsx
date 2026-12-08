import { formatMatchDay } from '../pages/postRules'

/** 카드 왼쪽의 날짜 블록. 일 숫자와 `12월 토`(한국 시간). muted면 회색(거절된 경기). 장식이라 읽어 주지 않는다. */
export function MatchDateBlock({ matchAt, muted = false }: { matchAt: string; muted?: boolean }) {
  const { day, caption } = formatMatchDay(matchAt)
  return (
    <span className={muted ? 'date-block muted' : 'date-block'} aria-hidden="true">
      <span className="date-block-day">{day}</span>
      <span className="date-block-caption">{caption}</span>
    </span>
  )
}
