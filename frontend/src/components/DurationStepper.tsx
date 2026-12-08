import { DURATION_OPTIONS, durationLabel, stepDuration } from '../pages/postRules'

type Props = {
  value: number
  onChange: (minutes: number) => void
}

/** 진행 시간을 30분씩 늘리고 줄이는 스테퍼. 서버가 받는 60~180분 밖으로는 가지 않는다. */
export function DurationStepper({ value, onChange }: Props) {
  const min = DURATION_OPTIONS[0]
  const max = DURATION_OPTIONS[DURATION_OPTIONS.length - 1]
  return (
    <div className="stepper" role="group" aria-label="진행 시간">
      <button
        type="button"
        className="stepper-button"
        aria-label="30분 줄이기"
        disabled={value <= min}
        onClick={() => onChange(stepDuration(value, -1))}
      >
        −
      </button>
      <output className="stepper-value">{durationLabel(value)}</output>
      <button
        type="button"
        className="stepper-button"
        aria-label="30분 늘리기"
        disabled={value >= max}
        onClick={() => onChange(stepDuration(value, 1))}
      >
        +
      </button>
    </div>
  )
}
