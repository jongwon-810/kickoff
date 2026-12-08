import { useTeamReputation } from '../api/team'
import { formatMannerScore } from '../pages/postRules'
import { LoadError } from './LoadError'

/** 팀 상세의 평판(매너 평균, 노쇼, 당일 취소)과 전적(승·무·패). 누구나 본다. */
export function TeamReputation({ id }: { id: number }) {
  const { data, isError, error, refetch } = useTeamReputation(id)

  if (isError) {
    return <LoadError error={error} onRetry={() => refetch()} />
  }
  if (!data) {
    return null
  }
  const played = data.wins + data.draws + data.losses
  const percent = (count: number) => `${(count / played) * 100}%`
  return (
    <>
      <section className="team-section" aria-labelledby="team-reputation-title">
        <h2 id="team-reputation-title">평판</h2>
        <div className="trust-row">
          <span className={data.mannerScore === null ? 'trust-manner none' : 'trust-manner'}>
            {formatMannerScore(data.mannerScore)}
          </span>
          {data.mannerScore !== null && <span className="trust-label">매너 점수</span>}
          {data.reviewCount > 0 && <span className="trust-label">{`평가 ${data.reviewCount}건`}</span>}
        </div>
        <div className="record-chips">
          <span className="record-chip" data-warn={data.noShowCount > 0 ? 'true' : undefined}>{`노쇼 ${data.noShowCount}`}</span>
          <span className="record-chip" data-warn={data.lateCancelCount > 0 ? 'true' : undefined}>{`당일 취소 ${data.lateCancelCount}`}</span>
        </div>
      </section>
      <section className="team-section" aria-labelledby="team-record-title">
        <h2 id="team-record-title">전적</h2>
        <p className={played === 0 ? 'record-line none' : 'record-line'}>
          {played === 0 ? '아직 경기가 없어요.' : `${data.wins}승 ${data.draws}무 ${data.losses}패`}
        </p>
        {played > 0 && (
          <>
            <div className="team-record-bar" aria-hidden="true">
              <span className="bar-win" style={{ width: percent(data.wins) }} />
              <span className="bar-draw" style={{ width: percent(data.draws) }} />
            </div>
            <p className="trust-label">{played}경기</p>
          </>
        )}
      </section>
    </>
  )
}
