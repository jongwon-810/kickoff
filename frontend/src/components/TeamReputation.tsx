import { useTeamReputation } from '../api/team'
import { formatMannerScore } from '../pages/postRules'
import { LoadError } from './LoadError'
import { StatRow } from './StatRow'

/**
 * 팀의 평판(매너 평균, 평가 수, 노쇼, 당일 취소)과 전적(승·무·패). 누구나 본다.
 * summary를 켜면(팝업) 전적을 한 줄로 줄이고, 끄면(팀 상세) 승률과 막대까지 보여 준다.
 */
export function TeamReputation({ id, summary = false }: { id: number; summary?: boolean }) {
  const { data, isError, error, refetch } = useTeamReputation(id)

  if (isError) {
    return <LoadError error={error} onRetry={() => refetch()} />
  }
  if (!data) {
    return null
  }
  const played = data.wins + data.draws + data.losses
  const noRating = data.mannerScore === null
  const cells = [
    { label: '매너', value: formatMannerScore(data.mannerScore), tone: noRating ? ('muted' as const) : undefined },
    { label: '평가', value: `${data.reviewCount}건` },
    { label: '노쇼', value: data.noShowCount, tone: data.noShowCount > 0 ? ('warn' as const) : undefined },
    { label: '당일 취소', value: data.lateCancelCount, tone: data.lateCancelCount > 0 ? ('warn' as const) : undefined },
  ]

  const recordText = `${data.wins}승 ${data.draws}무 ${data.losses}패`

  if (summary) {
    return (
      <section aria-label="평판 · 전적">
        <StatRow cells={cells} />
        <p className="team-dialog-line">
          <span>{played === 0 ? '전적' : `전적 ${played}경기`}</span>
          <strong>{played === 0 ? '아직 경기가 없어요' : recordText}</strong>
        </p>
      </section>
    )
  }
  const percent = (count: number) => `${(count / played) * 100}%`
  return (
    <section className="team-reputation" aria-label="평판 · 전적">
      <StatRow cells={cells} />
      <div>
        <h2 className="agenda-title">전적</h2>
        {played === 0 ? (
          <p className="team-note team-row">아직 경기가 없어요. 첫 경기를 치르면 전적이 쌓여요.</p>
        ) : (
          <div className="team-row">
            <div className="team-record-head">
              <span>
                <span className="team-record-name">승률 {Math.round((data.wins / played) * 100)}%</span>
                <span className="team-record-games"> {played}경기</span>
              </span>
              <span className="team-record-text">{recordText}</span>
            </div>
            <div className="team-record-bar" aria-hidden="true">
              <span className="bar-win" style={{ width: percent(data.wins) }} />
              <span className="bar-draw" style={{ width: percent(data.draws) }} />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
