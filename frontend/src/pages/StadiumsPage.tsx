import { BackHeader } from '../components/BackHeader'
import { PageHeader } from '../components/PageHeader'
import { StadiumPicker } from '../components/StadiumPicker'

/** 구장을 찾아보는 화면. 찾고 고르는 부분은 모집글 작성 화면과 함께 쓰는 StadiumPicker다. */
export function StadiumsPage() {
  return (
    <>
      <BackHeader to="/" label="뒤로" />
      <PageHeader title="구장 찾기" />
      <div className="page-body">
        <StadiumPicker />
      </div>
    </>
  )
}
