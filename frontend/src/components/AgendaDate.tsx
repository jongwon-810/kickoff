import { agendaDay } from '../pages/postRules'

/** 일정표 왼쪽의 날짜 칸 내용. 날짜 자체는 머리(h2)나 링크가 읽어 주므로 눈에만 보이게 한다. 월별 제목 아래에서는 달을 뺀다. */
export function AgendaDate({ matchAt, now, hideMonth = false }: { matchAt: string; now: Date; hideMonth?: boolean }) {
  const { weekday, day, month, near } = agendaDay(matchAt, now)
  return (
    <>
      <span aria-hidden="true">{weekday}</span>
      <strong aria-hidden="true">{day}</strong>
      {month && !hideMonth && <span aria-hidden="true">{month}</span>}
      {near && <span className="agenda-near">{near}</span>}
    </>
  )
}
