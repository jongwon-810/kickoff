import { useRef, useState } from 'react'
import type { MyTeam } from '../api/team'
import { teamInitial } from '../pages/postRules'
import { ROLE_LABELS } from '../pages/teamRules'
import { FilterButton } from './FilterButton'
import { FilterSheet } from './FilterSheet'

type Props = {
  teams: MyTeam[]
  /** 고른 팀의 id. 빈 문자열이면 모든 팀이다. */
  value: string
  onChange: (teamId: string) => void
  /** 결과를 세는 말. "신청", "경기". */
  noun: string
  /** 지금 조건에 맞는 개수. 아직 모르면 undefined. */
  count: number | undefined
}

/**
 * 신청·경기 탭에서 한 팀의 것만 골라 보는 필터. 줄 왼쪽에 지금 보는 팀과 개수를, 오른쪽에 필터 버튼을 둔다.
 * 팀이 하나면 고를 것이 없어 아무것도 그리지 않는다.
 */
export function TeamFilter({ teams, value, onChange, noun, count }: Props) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  if (teams.length < 2) return null

  const selected = teams.find((team) => String(team.id) === value)
  const total = count === undefined ? '' : ` ${count}건`
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }

  return (
    <>
      <div className="summary-row">
        <p className="summary-text">{`${selected ? selected.name : '전체 팀'} · ${noun}${total}`}</p>
        <FilterButton ref={button} count={selected ? 1 : 0} open={open} controls="team-filter" onClick={() => setOpen(true)} />
      </div>

      {open && (
        <FilterSheet
          id="team-filter"
          resultLabel={count === undefined ? `${noun} 보기` : `${noun} ${count}건 보기`}
          onReset={() => onChange('')}
          onClose={close}
        >
          <div className="field">
            <span className="field-label" id="team-filter-label">
              팀
            </span>
            <div className="filter-options" role="radiogroup" aria-labelledby="team-filter-label">
              <Option checked={!selected} onSelect={() => onChange('')} name="전체 팀" mark="전체" />
              {teams.map((team) => (
                <Option
                  key={team.id}
                  checked={selected?.id === team.id}
                  onSelect={() => onChange(String(team.id))}
                  name={team.name}
                  sub={ROLE_LABELS[team.role]}
                  mark={teamInitial(team.name)}
                  dark
                />
              ))}
            </div>
          </div>
        </FilterSheet>
      )}
    </>
  )
}

function Option({
  checked,
  onSelect,
  name,
  sub,
  mark,
  dark,
}: {
  checked: boolean
  onSelect: () => void
  name: string
  sub?: string
  mark: string
  dark?: boolean
}) {
  return (
    <label className="filter-option">
      <input type="radio" name="team-filter" checked={checked} onChange={onSelect} />
      <span className={dark ? 'filter-option-mark dark' : 'filter-option-mark'} aria-hidden="true">
        {mark}
      </span>
      <span className="filter-option-text">
        <span className="filter-option-name">{name}</span>
        {sub && <span className="filter-option-sub">{sub}</span>}
      </span>
    </label>
  )
}
