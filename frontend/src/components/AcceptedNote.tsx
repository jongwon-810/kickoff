import { Link } from 'react-router'

/**
 * 수락된 신청의 안내. 경기는 나중에 취소될 수 있어 "확정됐다"고 단정하지 않고 경기 화면으로 보낸다.
 * 경기 id를 알면 그 경기로, 모르면 경기 목록으로 연결한다.
 */
export function AcceptedNote({ gameId }: { gameId: number | null }) {
  return (
    <p role="status">
      수락된 신청이에요.{' '}
      <Link to={gameId === null ? '/games' : `/games/${gameId}`} className="team-link">
        경기 보기
      </Link>
    </p>
  )
}
