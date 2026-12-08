import type { FeePolicy } from '../api/post'
import { FEE_LABELS, previewSummary, teamInitial } from '../pages/postRules'

type Props = {
  hostName: string | null
  date: string
  time: string
  durationMin: number
  feePolicy: FeePolicy
  stadiumName: string | null
}

/** 글쓰기 화면 위의 미리보기. 입력한 값으로 목록에 보일 카드를 바로 그린다. */
export function PostPreview({ hostName, date, time, durationMin, feePolicy, stadiumName }: Props) {
  const summary = previewSummary({ date, time, durationMin })
  return (
    <div className="post-preview" role="group" aria-label="미리보기">
      <p className="post-preview-label">이렇게 보여요</p>
      <div className="post-preview-card">
        <span className="post-card-top">
          {summary ? (
            <span className="post-card-time">
              <strong>{summary.start}</strong>
              <span className="post-card-end">– {summary.end}</span>
            </span>
          ) : (
            <span className="post-preview-empty">날짜와 시간을 정해 주세요</span>
          )}
          <span className="post-card-fee">{FEE_LABELS[feePolicy]}</span>
        </span>
        <span className="post-card-team">
          <span className="post-card-initial" aria-hidden="true">
            {hostName ? teamInitial(hostName) : '?'}
          </span>
          <span className="post-card-who">
            <span className="post-card-name">{hostName ?? '주최 팀을 골라 주세요'}</span>
            <span className="post-card-sub">{stadiumName ?? '구장을 골라 주세요'}</span>
          </span>
        </span>
      </div>
    </div>
  )
}
