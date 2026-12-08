import { useState, type ReactNode } from 'react'
import type { TeamProfile } from '../api/team'
import { formationSummary, MODE_LABELS, type FormationMode } from '../pages/teamRules'
import { FormationPitch } from './FormationPitch'

type Props = {
  profile: Pick<TeamProfile, 'formationsEleven' | 'formationsSix'>
  /** 고른 포메이션이 하나도 없을 때 대신 보여 줄 안내. 없으면 카드를 그리지 않는다(팀장이 아닌 사람에게는 빈 카드가 필요 없다). */
  emptyAction?: ReactNode
}

const MODES: FormationMode[] = ['ELEVEN', 'SIX']

/**
 * 팀의 주요 포메이션. 경기 방식(11 vs 11 / 6 vs 6)을 고르면 그 방식에서 고른 포메이션이 칩으로 나오고,
 * 칩을 누르면 선수 배치가 바뀐다. 먼저 오는 것이 대표라 처음에 보인다.
 */
export function TeamFormationCard({ profile, emptyAction }: Props) {
  const lists: Record<FormationMode, string[]> = { ELEVEN: profile.formationsEleven, SIX: profile.formationsSix }
  const [mode, setMode] = useState<FormationMode>(lists.ELEVEN.length === 0 && lists.SIX.length > 0 ? 'SIX' : 'ELEVEN')
  const [chosen, setChosen] = useState<string>()
  const list = lists[mode]
  const selected = chosen && list.includes(chosen) ? chosen : list[0]

  if (lists.ELEVEN.length + lists.SIX.length === 0) {
    return emptyAction ? (
      <section className="card team-card-body" aria-labelledby="team-formation-title">
        <h2 id="team-formation-title">주요 포메이션</h2>
        <div className="team-empty">
          <p>아직 정하지 않았어요. 상대 팀이 어떻게 뛰는 팀인지 알 수 있어요.</p>
          {emptyAction}
        </div>
      </section>
    ) : null
  }
  return (
    <section className="card team-card-body" aria-labelledby="team-formation-title">
      <h2 id="team-formation-title">주요 포메이션</h2>
      <div className="seg" role="group" aria-label="경기 방식">
        {MODES.map((item) => (
          <button key={item} type="button" aria-pressed={item === mode} onClick={() => setMode(item)}>
            {MODE_LABELS[item]}
          </button>
        ))}
      </div>
      {selected ? (
        <>
          <div className="pick-chips" role="group" aria-label="포메이션">
            {list.map((formation) => (
              <button
                key={formation}
                type="button"
                className="pick-chip"
                aria-pressed={formation === selected}
                onClick={() => setChosen(formation)}
              >
                {formation}
              </button>
            ))}
          </div>
          <FormationPitch formation={selected} />
          <p className="team-note">{formationSummary(selected)}</p>
        </>
      ) : (
        <p className="team-note">이 경기 방식은 아직 정하지 않았어요.</p>
      )}
    </section>
  )
}
