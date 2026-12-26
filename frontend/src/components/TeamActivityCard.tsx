import type { TeamProfile } from '../api/team'
import { formatPlayDays, formatPlayTimes } from '../pages/teamRules'

type Props = { profile: Pick<TeamProfile, 'playDays' | 'playTimes' | 'playPlace'> }

/** 팀이 주로 뛰는 요일·시간대·구장. 구장은 치른 경기에서 정해지고, 하나도 없으면 아무것도 그리지 않는다. */
export function TeamActivityCard({ profile }: Props) {
  const rows = [
    { label: '요일', value: formatPlayDays(profile.playDays) },
    { label: '시간대', value: formatPlayTimes(profile.playTimes) },
    {
      label: '구장',
      value: profile.playPlace ? `${profile.playPlace.region.split(' ').pop()} · ${profile.playPlace.stadiumName}` : '',
    },
  ].filter((row) => row.value)
  if (rows.length === 0) {
    return null
  }
  return (
    <section aria-labelledby="team-activity-title">
      <h2 id="team-activity-title" className="agenda-title">
        활동
      </h2>
      <dl className="team-activity">
        {rows.map((row) => (
          <div key={row.label} className="team-row">
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
