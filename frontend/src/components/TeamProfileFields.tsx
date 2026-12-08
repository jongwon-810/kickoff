import { useId, useState } from 'react'
import type { DayName, PlayTime } from '../api/team'
import {
  DAYS,
  FORMATIONS,
  formationSummary,
  MAX_FORMATIONS,
  MODE_LABELS,
  TIMES,
  type FormationMode,
} from '../pages/teamRules'
import { FormationPitch } from './FormationPitch'

export const INTRO_MAX = 80

/** 입력 중인 팀 프로필. 포메이션은 먼저 고른 것이 대표다. */
export type ProfileDraft = {
  intro: string
  formations: Record<FormationMode, string[]>
  playDays: DayName[]
  playTimes: PlayTime[]
}

type Props = { draft: ProfileDraft; onChange: (draft: ProfileDraft) => void }

const MODES: FormationMode[] = ['ELEVEN', 'SIX']

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

/** 팀 정보 고치기의 소개·포메이션·활동 입력. 구장은 치른 경기에서 자동으로 정해져 입력하지 않는다. */
export function TeamProfileFields({ draft, onChange }: Props) {
  const id = useId()
  const [mode, setMode] = useState<FormationMode>('ELEVEN')
  const picked = draft.formations[mode]
  const full = picked.length >= MAX_FORMATIONS
  const set = (patch: Partial<ProfileDraft>) => onChange({ ...draft, ...patch })

  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-intro`}>소개</label>
        <textarea
          id={`${id}-intro`}
          rows={3}
          maxLength={INTRO_MAX}
          value={draft.intro}
          onChange={(event) => set({ intro: event.target.value })}
        />
        <p className="field-count">
          {draft.intro.length} / {INTRO_MAX}
        </p>
      </div>

      <fieldset className="field">
        <legend>주요 포메이션</legend>
        <p className="field-hint">경기 방식마다 {MAX_FORMATIONS}개까지 골라요. 먼저 고른 것이 대표예요.</p>
        <div className="seg" role="group" aria-label="경기 방식">
          {MODES.map((item) => (
            <button key={item} type="button" aria-pressed={item === mode} onClick={() => setMode(item)}>
              {MODE_LABELS[item]}
            </button>
          ))}
        </div>
        <div className="pick-grid">
          {FORMATIONS[mode].map((formation) => {
            const on = picked.includes(formation)
            return (
              <button
                key={formation}
                type="button"
                className="pick-option"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => set({ formations: { ...draft.formations, [mode]: toggle(picked, formation) } })}
              >
                {formation}
                <span className="pick-mark" aria-hidden="true">
                  {on && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7" />
                    </svg>
                  )}
                </span>
              </button>
            )
          })}
        </div>
        {picked.length > 0 && (
          <>
            <p className="field-hint">
              대표 <strong>{picked[0]}</strong> · {formationSummary(picked[0])}
            </p>
            <FormationPitch formation={picked[0]} height={150} />
          </>
        )}
      </fieldset>

      <fieldset className="field">
        <legend>주로 뛰는 요일</legend>
        <p className="field-hint">여러 개 고를 수 있어요.</p>
        <div className="pick-row">
          {DAYS.map((day) => (
            <button
              key={day.value}
              type="button"
              className="pick-chip"
              aria-pressed={draft.playDays.includes(day.value)}
              onClick={() => set({ playDays: toggle(draft.playDays, day.value) })}
            >
              {day.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="field">
        <legend>주로 뛰는 시간대</legend>
        <p className="field-hint">여러 개 고를 수 있어요.</p>
        <div className="pick-row">
          {TIMES.map((time) => (
            <button
              key={time.value}
              type="button"
              className="pick-chip"
              aria-pressed={draft.playTimes.includes(time.value)}
              onClick={() => set({ playTimes: toggle(draft.playTimes, time.value) })}
            >
              {time.label}
            </button>
          ))}
        </div>
      </fieldset>

      <p className="info-hint">뛰는 곳은 치른 경기의 구장에서 자동으로 보여줘요.</p>
    </>
  )
}
