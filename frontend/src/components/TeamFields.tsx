import { useId } from 'react'
import type { SkillLevel } from '../api/team'
import { SEOUL_DISTRICTS, SKILL_LABELS } from '../pages/teamRules'
import { TextField } from './TextField'

type Props = {
  errors: { name?: string; region?: string; skillLevel?: string }
  /** 수정 화면에서 현재 값을 채워 둔다. */
  defaults?: { name: string; region: string; skillLevel: SkillLevel }
}

/** 팀 이름, 지역, 실력 입력. 만들기와 수정이 함께 쓴다. */
export function TeamFields({ errors, defaults }: Props) {
  const id = useId()
  return (
    <>
      <TextField
        label="팀 이름"
        name="name"
        autoComplete="off"
        defaultValue={defaults?.name}
        error={errors.name}
      />

      <div className="field">
        <label htmlFor={`${id}-region`}>지역</label>
        <select
          id={`${id}-region`}
          name="region"
          defaultValue={defaults?.region ?? ''}
          aria-invalid={errors.region ? true : undefined}
          aria-describedby={errors.region ? `${id}-region-error` : undefined}
        >
          <option value="">선택해 주세요</option>
          {SEOUL_DISTRICTS.map((district) => (
            <option key={district} value={`서울 ${district}`}>
              {district}
            </option>
          ))}
        </select>
        {errors.region && (
          <p id={`${id}-region-error`} className="alert">
            {errors.region}
          </p>
        )}
      </div>

      <fieldset
        className="field skill-field"
        aria-describedby={errors.skillLevel ? `${id}-skill-error` : undefined}
      >
        <legend>실력</legend>
        <div className="skill-options">
          {Object.entries(SKILL_LABELS).map(([value, label]) => (
            <label key={value}>
              <input
                type="radio"
                name="skillLevel"
                value={value}
                defaultChecked={defaults?.skillLevel === value}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {errors.skillLevel && (
          <p id={`${id}-skill-error`} className="alert">
            {errors.skillLevel}
          </p>
        )}
      </fieldset>
    </>
  )
}
