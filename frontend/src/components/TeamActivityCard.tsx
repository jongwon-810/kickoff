import type { TeamProfile } from '../api/team'
import { formatPlayDays, formatPlayTimes } from '../pages/teamRules'

type Props = { profile: Pick<TeamProfile, 'playDays' | 'playTimes' | 'playPlace'> }

const ICONS = {
  cal: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  pin: (
    <>
      <path d="M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
}

/** 팀이 주로 뛰는 요일·시간대·구장. 구장은 치른 경기에서 정해지고, 하나도 없으면 카드를 그리지 않는다. */
export function TeamActivityCard({ profile }: Props) {
  const rows = [
    { icon: ICONS.cal, label: '주로 뛰는 요일', value: formatPlayDays(profile.playDays) },
    { icon: ICONS.clock, label: '주로 뛰는 시간대', value: formatPlayTimes(profile.playTimes) },
    {
      icon: ICONS.pin,
      label: '주로 뛰는 곳',
      value: profile.playPlace ? `${profile.playPlace.region.split(' ').pop()} · ${profile.playPlace.stadiumName}` : '',
    },
  ].filter((row) => row.value)
  if (rows.length === 0) {
    return null
  }
  return (
    <section className="card team-card-body" aria-labelledby="team-activity-title">
      <h2 id="team-activity-title">활동</h2>
      <dl className="team-activity">
        {rows.map((row) => (
          <div key={row.label}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {row.icon}
            </svg>
            <div>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  )
}
