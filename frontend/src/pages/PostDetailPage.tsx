import { Link, useParams } from 'react-router'
import { usePost, type Post } from '../api/post'
import { ApiError } from '../api/error'
import { BackHeader } from '../components/BackHeader'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { ApplyBar } from '../components/ApplyBar'
import { PostHero } from '../components/PostHero'
import { PostHostCard } from '../components/PostHostCard'
import { PostManageMenu } from '../components/PostManageMenu'
import { ReceivedSummary } from '../components/ReceivedSummary'
import { SentRequest } from '../components/SentRequest'
import { StadiumMap } from '../components/StadiumMap'

export function PostDetailPage() {
  const { postId } = useParams()
  const id = Number(postId)
  // 숫자가 아닌 주소는 서버에 묻지 않고 없는 글로 본다.
  if (!Number.isSafeInteger(id) || id <= 0) {
    return <PostGone title="글을 찾을 수 없어요">주소가 바뀌었거나 잘못 입력됐습니다.</PostGone>
  }
  return <PostDetail key={id} id={id} />
}

function PostDetail({ id }: { id: number }) {
  const query = usePost(id)

  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return <PostGone title="글을 찾을 수 없어요">주소가 바뀌었거나 글이 없어졌어요.</PostGone>
    }
    return (
      <>
        <BackHeader to="/" label="뒤로" />
        <div className="page-body">
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        </div>
      </>
    )
  }
  if (!query.data) {
    return <p className="page-body">불러오는 중…</p>
  }
  if (query.data.status === 'CANCELED') {
    return <PostGone title="삭제된 글이에요">이 모집글은 지워졌어요.</PostGone>
  }
  return <PostBody post={query.data} />
}

function PostBody({ post }: { post: Post }) {
  const { stadium } = post
  return (
    <>
      <BackHeader
        to="/"
        label="뒤로"
        title="모집글"
        heading
        action={post.canManage && post.status === 'OPEN' ? <PostManageMenu post={post} /> : undefined}
      />
      <div className="page-body post-detail">
        <PostHero post={post} />
        {post.canManage && <ReceivedSummary post={post} />}
        <PostHostCard host={post.host} />
        <SentRequest postId={post.id} />

        <section className="band-section" aria-labelledby="place-title">
          <h2 id="place-title">구장 위치</h2>
          <StadiumMap origin={null} stadiums={[stadium]} selectedId={stadium.id} onSelect={() => {}} />
        </section>
      </div>
      <ApplyBar post={post} />
    </>
  )
}

function PostGone({ title, children }: { title: string; children: string }) {
  return (
    <>
      <BackHeader to="/" label="뒤로" />
      <PageHeader title={title} />
      <div className="page-body">
        <p>{children}</p>
        <Link to="/">홈으로</Link>
      </div>
    </>
  )
}
