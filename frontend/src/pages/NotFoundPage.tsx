import { Link } from 'react-router'
import { PageHeader } from '../components/PageHeader'

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="페이지를 찾을 수 없습니다" />
      <div className="page-body">
        <p>주소가 바뀌었거나 잘못 입력됐습니다.</p>
        <Link to="/">홈으로</Link>
      </div>
    </>
  )
}
