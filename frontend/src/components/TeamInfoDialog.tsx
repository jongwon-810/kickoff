import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import type { PostHost } from '../api/post'
import { useTeamProfile } from '../api/team'
import { teamInitial } from '../pages/postRules'
import { SKILL_LABELS } from '../pages/teamRules'
import { TeamReputation } from './TeamReputation'

type Props = {
  host: Pick<PostHost, 'id' | 'name' | 'region' | 'skillLevel'>
  onClose: () => void
}

/**
 * 화면 가운데에 뜨는 팀 정보. 하던 일을 멈추지 않고 팀의 평판과 전적, 대표 포메이션만 훑어본 뒤 닫는다.
 * 더 알고 싶으면 "자세히 보기"로 팀 탭의 팀 상세로 간다.
 * Esc나 바깥을 눌러도 닫히고, 처음 초점은 닫기 버튼에 둔다.
 */
export function TeamInfoDialog({ host, onClose }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null)
  // 대표 포메이션은 팀 상세 조회에서 온다. 늦거나 실패해도 팝업의 나머지는 그대로 보인다.
  const profile = useTeamProfile(host.id)
  const main = profile.data?.formationsEleven[0] ?? profile.data?.formationsSix[0]

  useEffect(() => {
    closeButton.current?.focus()
  }, [])

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="sheet sheet-center team-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
        }}
      >
        <div className="team-dialog-head">
          <span className="team-card-initial" aria-hidden="true">
            {teamInitial(host.name)}
          </span>
          <div className="team-dialog-who">
            <h2 id="team-dialog-title">{host.name}</h2>
            <p className="team-hero-meta">
              <span className="hero-chip">{SKILL_LABELS[host.skillLevel]}</span>
              <span className="hero-chip">{host.region}</span>
            </p>
          </div>
          <button ref={closeButton} type="button" className="dialog-close" aria-label="닫기" onClick={onClose}>
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <TeamReputation id={host.id} summary />
        {main && (
          <p className="team-dialog-formation">
            <span>주요 포메이션</span>
            <strong>{main}</strong>
          </p>
        )}
        <Link to={`/teams/${host.id}`} className="button-link primary team-dialog-more">
          자세히 보기
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      </div>
    </div>
  )
}
