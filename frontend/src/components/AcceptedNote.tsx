import { Link } from 'react-router'

/**
 * 수락된 신청의 안내. 경기는 나중에 취소될 수 있어 "확정됐다"고 단정하지 않고 경기 화면으로 보낸다.
 * 신청에는 경기 id가 없어 경기 목록으로 연결한다.
 */
export function AcceptedNote() {
  return (
    <p role="status">
      수락된 신청이에요.{' '}
      <Link to="/games" className="team-link">
        경기 보기
      </Link>
    </p>
  )
}
