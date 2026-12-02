/** 조회 실패 안내와 다시 시도. */
export function LoadError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="team-section">
      <p role="alert" className="alert">
        {error.message}
      </p>
      <button type="button" className="secondary" onClick={onRetry}>
        다시 시도
      </button>
    </div>
  )
}
