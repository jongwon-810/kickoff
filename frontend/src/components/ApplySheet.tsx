import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { Post } from '../api/post'
import { useApply } from '../api/request'
import type { MyTeam } from '../api/team'
import { MESSAGE_MAX, messageError } from '../pages/requestRules'

type Props = {
  post: Post
  /** 신청할 수 있는 팀(주최 팀과 이미 신청한 팀은 빠져 있다). */
  teams: MyTeam[]
  onClose: () => void
}

/**
 * 신청 시트. 팀(하나면 이름만, 여럿이면 고른다)과 메시지를 받아 신청한다.
 * 신청에 성공하면 닫힌다. Esc나 바깥을 눌러도 닫히고, 처음 초점은 첫 입력에 둔다.
 */
export function ApplySheet({ post, teams, onClose }: Props) {
  const apply = useApply(post.id)
  const [teamId, setTeamId] = useState<number | null>(teams.length === 1 ? teams[0].id : null)
  const [message, setMessage] = useState('')
  const [teamProblem, setTeamProblem] = useState<string>()
  const problem = messageError(message)
  const firstInput = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  useEffect(() => {
    firstInput.current?.focus()
  }, [])

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    apply.reset()
    if (teamId === null) {
      setTeamProblem('신청할 팀을 골라 주세요.')
      return
    }
    if (problem) return
    apply.mutate({ applicantTeamId: teamId, message: message.trim() || null }, { onSuccess: onClose })
  }

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="apply-sheet-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <h2 id="apply-sheet-title" className="sheet-title">
          {post.host.name}에 신청해요
        </h2>
        <form className="form apply-form" noValidate onSubmit={handleSubmit}>
          {teams.length === 1 ? (
            <div className="field">
              <span className="field-label">신청 팀</span>
              <p className="field-value">{teams[0].name}</p>
            </div>
          ) : (
            <fieldset className="team-choice" aria-invalid={teamProblem ? true : undefined}>
              <legend className="field-label">신청 팀</legend>
              {teams.map((team, index) => (
                <label key={team.id} className="team-choice-item">
                  <input
                    type="radio"
                    name="apply-team"
                    value={team.id}
                    checked={teamId === team.id}
                    ref={index === 0 ? (firstInput as React.Ref<HTMLInputElement>) : undefined}
                    onChange={() => {
                      setTeamId(team.id)
                      setTeamProblem(undefined)
                    }}
                  />
                  <span>{team.name}</span>
                </label>
              ))}
              {teamProblem && <p className="alert">{teamProblem}</p>}
            </fieldset>
          )}
          <div className="field">
            <label htmlFor="apply-message">메시지 (선택)</label>
            <textarea
              id="apply-message"
              rows={3}
              ref={teams.length === 1 ? (firstInput as React.Ref<HTMLTextAreaElement>) : undefined}
              value={message}
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? 'apply-message-error' : undefined}
              placeholder="인사나 하고 싶은 말을 적어 보세요."
              onChange={(event) => setMessage(event.target.value)}
            />
            <p className="hint">
              {message.trim().length}/{MESSAGE_MAX}
            </p>
            {problem && (
              <p id="apply-message-error" className="alert">
                {problem}
              </p>
            )}
          </div>
          {apply.error && (
            <p role="alert" className="alert">
              {apply.error.message}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="secondary" onClick={onClose}>
              닫기
            </button>
            <button type="submit" className="primary apply-submit" disabled={apply.isPending}>
              신청하기
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
