import { useTeamReputation } from '../api/team'
import { formatMannerScore, recordChip } from '../pages/postRules'
import { LoadError } from './LoadError'
import { StatCells } from './StatCells'

/**
 * 팀의 평판(매너 평균, 평가 수, 노쇼, 당일 취소)과 전적(승·무·패). 누구나 본다.
 * summary를 켜면(팝업) 약속을 지켰는지 한 줄과 경기 수·승률을 더하고 칸을 2줄로 놓는다.
 * 끄면 팀 상세의 "평판 · 전적" 카드 하나로, 전적은 글자와 막대로 보여 준다.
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

  if (!summary) {
    const percent = (count: number) => `${(count / played) * 100}%`
    return (
      <section className="card team-card-body" aria-labelledby="team-reputation-title">
        <h2 id="team-reputation-title">평판 · 전적</h2>
        {/* 매너가 "평가 없음"이면 칸이 좁아 글자가 넘치므로 2줄로 놓는다. */}
        <StatCells cells={cells} columns={noRating ? 2 : 4} />
        {played === 0 ? (
          <p className="team-note">아직 경기가 없어요. 첫 경기를 치르면 전적이 쌓여요.</p>
        ) : (
          <div className="team-record">
            <div className="team-record-line">
              <strong>
                {data.wins}승 {data.draws}무 {data.losses}패
              </strong>
              <span>승률 {Math.round((data.wins / played) * 100)}%</span>
            </div>
            <div className="team-record-bar" aria-hidden="true">
              <span className="bar-win" style={{ width: percent(data.wins) }} />
              <span className="bar-draw" style={{ width: percent(data.draws) }} />
            </div>
          </div>
        )}
      </section>
    )
  }

  const record = recordChip({ noShowCount: data.noShowCount, lateCancelCount: data.lateCancelCount })
  return (
    <div className="card team-reputation">
      {played > 0 && (
        <p className="team-promise" data-warn={record.warn ? 'true' : undefined}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            {record.warn ? <path d="M12 7v6M12 16.5v.5" /> : <path d="M8 12.5l3 3 5-6" />}
          </svg>
          {record.warn ? record.text : '약속을 잘 지켜요'}
        </p>
      )}
      <section className="team-section" aria-labelledby="team-reputation-title">
        <h2 id="team-reputation-title">평판</h2>
        <StatCells cells={cells} />
      </section>
      <section className="team-section" aria-labelledby="team-record-title">
        <div className="team-record-title">
          <h2 id="team-record-title">전적</h2>
          {played > 0 && (
            <span className="team-record-summary">
              {played}경기 · 승률 {Math.round((data.wins / played) * 100)}%
            </span>
          )}
        </div>
        {played === 0 ? (
          <p className="record-line none">아직 경기가 없어요.</p>
        ) : (
          <StatCells
            cells={[
              { label: '승', value: data.wins, tone: 'dark' },
              { label: '무', value: data.draws },
              { label: '패', value: data.losses },
            ]}
          />
        )}
      </section>
    </div>
  )
}
