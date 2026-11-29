/** 화면 제목. 배경의 센터 서클은 index.css에서 그린다. */
export function PageHeader({ title }: { title: string }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
    </header>
  )
}
