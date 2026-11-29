import { PageHeader } from '../components/PageHeader'

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="page-body">준비 중입니다.</p>
    </>
  )
}
