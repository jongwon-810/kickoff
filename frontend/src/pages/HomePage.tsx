import { Link } from 'react-router'
import { useHello } from '../api/hello'
import { PageHeader } from '../components/PageHeader'

export function HomePage() {
  return (
    <>
      <PageHeader title="모집글" />
      <div className="page-body">
        <Link to="/stadiums" className="button-link secondary">
          구장 찾기
        </Link>
        <ServerStatus />
      </div>
    </>
  )
}

function ServerStatus() {
  const { isPending, isError, error, refetch } = useHello()

  if (isPending) {
    return <p>서버 확인 중…</p>
  }
  if (isError) {
    return (
      <>
        <p role="alert" className="alert">
          {error.message}
        </p>
        <button type="button" onClick={() => refetch()}>
          다시 시도
        </button>
      </>
    )
  }
  return <p>서버에 연결됐습니다.</p>
}
