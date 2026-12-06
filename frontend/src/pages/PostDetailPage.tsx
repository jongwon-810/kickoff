import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useDeletePost, usePost, type Post } from '../api/post'
import { ApiError } from '../api/error'
import { BackHeader } from '../components/BackHeader'
import { ConfirmPanel } from '../components/ConfirmPanel'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { PostApply } from '../components/PostApply'
import { PostRequests } from '../components/PostRequests'
import { StadiumMap } from '../components/StadiumMap'
import { FEE_LABELS, formatMannerScore, formatMatchRange } from './postRules'
import { SKILL_LABELS } from './teamRules'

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
  const { host, stadium } = post
  const open = post.status === 'OPEN'
  return (
    <>
      <BackHeader to="/" label="뒤로" />
      <PageHeader title={host.name} />
      <div className="page-body post-detail">
        <p className="team-meta">
          {host.region} · {SKILL_LABELS[host.skillLevel]}
        </p>
        <Link to={`/teams/${host.id}`} className="team-link">
          팀 보기
        </Link>

        <section className="team-section" aria-labelledby="trust-title">
          <h2 id="trust-title">팀 평판</h2>
          <div className="trust-row">
            <span className="trust-manner">{formatMannerScore(host.mannerScore)}</span>
            {host.reviewCount > 0 && <span>평가 {host.reviewCount}건</span>}
            <span>노쇼 {host.noShowCount}</span>
            <span>당일 취소 {host.lateCancelCount}</span>
          </div>
        </section>

        <section className="team-section" aria-labelledby="match-title">
          <h2 id="match-title">경기 정보</h2>
          <dl className="info-list">
            <dt>일시</dt>
            <dd>{formatMatchRange(post.matchAt, post.durationMin)}</dd>
            <dt>구장</dt>
            <dd>
              <span className="info-strong">{stadium.name}</span>
              <span className="info-sub">{stadium.address}</span>
            </dd>
            <dt>방식</dt>
            <dd>11:11</dd>
            <dt>비용</dt>
            <dd>{FEE_LABELS[post.feePolicy]}</dd>
            {post.note && (
              <>
                <dt>메모</dt>
                <dd className="info-note">{post.note}</dd>
              </>
            )}
          </dl>
          <StadiumMap origin={null} stadiums={[stadium]} selectedId={stadium.id} onSelect={() => {}} />
        </section>

        {!open && <p role="status">모집이 마감됐어요.</p>}
        <PostApply post={post} />
        {post.canManage && <PostRequests post={post} />}
        {open && post.canManage && <ManageActions post={post} />}
      </div>
    </>
  )
}

/** 주최 팀의 팀장·운영진이 글을 고치거나 지운다. */
function ManageActions({ post }: { post: Post }) {
  const navigate = useNavigate()
  const remove = useDeletePost(post.id)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="post-actions">
      {!confirming && (
        <div className="manage-row">
          <Link to={`/posts/${post.id}/edit`} className="button-link secondary">
            수정
          </Link>
          <button type="button" className="secondary" onClick={() => setConfirming(true)}>
            삭제
          </button>
        </div>
      )}
      {confirming && (
        <ConfirmPanel
          title="모집글을 삭제할까요?"
          confirmLabel="삭제"
          busy={remove.isPending}
          error={remove.error}
          onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate('/') })}
          onCancel={() => setConfirming(false)}
        >
          삭제하면 목록에서 사라져요. 대기 중인 신청은 모두 거절돼요.
        </ConfirmPanel>
      )}
    </div>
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
