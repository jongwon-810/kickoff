import { PageHeader } from '../components/PageHeader'

/** 화면을 그리다 오류가 난 경우. 내부 오류 메시지는 보여주지 않는다. */
export function ErrorPage() {
  return (
    <div className="app">
      <PageHeader title="화면을 표시할 수 없습니다" />
      <div className="page-body">
        <p>잠시 후 다시 접속해 주세요.</p>
        {/* 오류 상태를 버리기 위해 전체를 다시 불러온다. */}
        <a href="/">홈으로</a>
      </div>
    </div>
  )
}
