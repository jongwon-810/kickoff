import { useMyPostRequests } from '../api/request'
import { useSession } from '../api/useSession'

/** 이 글에 보낸 대기 중인 신청의 메시지. 상태와 취소 버튼은 아래 고정 영역(ApplyBar)에 있어, 메시지가 없으면 그리지 않는다. */
export function SentRequest({ postId }: { postId: number }) {
  const authenticated = useSession() === 'authenticated'
  const { data } = useMyPostRequests(postId, authenticated)
  const request = data?.find((item) => item.status === 'PENDING')
  if (!request?.message) {
    return null
  }
  return (
    <section className="band-section" aria-labelledby="sent-title">
      <h2 id="sent-title">보낸 신청</h2>
      <div>
        <strong>{request.applicant.name}</strong>
        <p className="sent-message">{request.message}</p>
      </div>
    </section>
  )
}
