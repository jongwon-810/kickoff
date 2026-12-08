import { useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/error'
import {
  useCreatePost,
  usePost,
  useUpdatePost,
  type FeePolicy,
  type Post,
} from '../api/post'
import type { Stadium } from '../api/stadium'
import { useMyTeams, type MyTeam } from '../api/team'
import { BackHeader } from '../components/BackHeader'
import { LoadError } from '../components/LoadError'
import { PageHeader } from '../components/PageHeader'
import { DurationStepper } from '../components/DurationStepper'
import { PostPreview } from '../components/PostPreview'
import { StadiumSelect, type PickedStadium } from '../components/StadiumSelect'
import {
  DEFAULT_DURATION,
  FEE_HINTS,
  FEE_LABELS,
  fromKstInputs,
  previewSummary,
  NOTE_MAX,
  toKstInputs,
  validatePostForm,
  type PostFormErrors,
} from './postRules'

type FormInput = {
  hostTeamId: number
  stadiumId: number
  matchAt: string
  durationMin: number
  feePolicy: FeePolicy
  /** 앞뒤 공백을 뺀 메모. 비었으면 빈 문자열. */
  note: string
}

const FEES = Object.keys(FEE_LABELS) as FeePolicy[]

/** 모집글 쓰기. 팀장·운영진인 팀만 주최 팀이 될 수 있다. */
export function PostCreatePage() {
  const myTeams = useMyTeams()
  const create = useCreatePost()
  const navigate = useNavigate()

  let body
  if (myTeams.isError) {
    body = <LoadError error={myTeams.error} onRetry={() => myTeams.refetch()} />
  } else if (!myTeams.data) {
    body = <p>불러오는 중…</p>
  } else {
    const teams = myTeams.data.filter((mine) => mine.role === 'LEADER' || mine.role === 'MANAGER')
    if (teams.length === 0) {
      body =
        myTeams.data.length === 0 ? (
          <>
            <p>팀을 먼저 만들어 주세요.</p>
            <Link to="/teams/new" className="button-link">
              팀 만들기
            </Link>
          </>
        ) : (
          <>
            <p>팀장이나 운영진만 모집글을 올릴 수 있어요.</p>
            <Link to="/">홈으로</Link>
          </>
        )
    } else {
      body = (
        <PostForm
          hosts={teams}
          submitLabel="올리기"
          pending={create.isPending}
          error={create.error}
          onSubmit={(input) =>
            create.mutate(
              { ...input, note: input.note || null },
              { onSuccess: (post) => navigate(`/posts/${post.id}`, { replace: true }) },
            )
          }
          onEdit={create.reset}
        />
      )
    }
  }

  return (
    <>
      <BackHeader to="/" label="뒤로" />
      <PageHeader title="모집글 쓰기" />
      <div className="page-body">{body}</div>
    </>
  )
}

/** 모집글 수정. 주최 팀은 바꿀 수 없다. */
export function PostEditPage() {
  const { postId } = useParams()
  const id = Number(postId)
  // 숫자가 아닌 주소는 서버에 묻지 않고 없는 글로 본다.
  if (!Number.isSafeInteger(id) || id <= 0) {
    return <EditShell id={null} title="글을 찾을 수 없어요" />
  }
  return <PostEdit key={id} id={id} />
}

function PostEdit({ id }: { id: number }) {
  const query = usePost(id)

  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return <EditShell id={null} title="글을 찾을 수 없어요" />
    }
    return (
      <EditShell id={id} title="모집글 수정">
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      </EditShell>
    )
  }
  if (!query.data) {
    return (
      <EditShell id={id} title="모집글 수정">
        <p>불러오는 중…</p>
      </EditShell>
    )
  }
  const post = query.data
  return (
    <EditShell id={id} title="모집글 수정">
      {!post.canManage ? (
        <>
          <p>팀장이나 운영진만 수정할 수 있어요.</p>
          <Link to={`/posts/${id}`}>글로 돌아가기</Link>
        </>
      ) : post.status !== 'OPEN' ? (
        <>
          <p>모집 중인 글만 수정할 수 있어요.</p>
          <Link to={`/posts/${id}`}>글로 돌아가기</Link>
        </>
      ) : (
        <EditForm post={post} />
      )}
    </EditShell>
  )
}

function EditShell({ id, title, children }: { id: number | null; title: string; children?: React.ReactNode }) {
  return (
    <>
      <BackHeader to={id === null ? '/' : `/posts/${id}`} label="뒤로" />
      <PageHeader title={title} />
      <div className="page-body">
        {children ?? (
          <>
            <p>주소가 바뀌었거나 글이 없어졌어요.</p>
            <Link to="/">홈으로</Link>
          </>
        )}
      </div>
    </>
  )
}

function EditForm({ post }: { post: Post }) {
  const navigate = useNavigate()
  const update = useUpdatePost(post.id)
  const { date, time } = toKstInputs(post.matchAt)

  return (
    <PostForm
      hosts={{ id: post.host.id, name: post.host.name }}
      initial={{
        date,
        time,
        durationMin: post.durationMin,
        stadium: post.stadium,
        feePolicy: post.feePolicy,
        note: post.note ?? '',
      }}
      submitLabel="저장"
      pending={update.isPending}
      error={update.error}
      onSubmit={({ stadiumId, matchAt, durationMin, feePolicy, note }) =>
        // 메모를 비워 저장하면 빈 문자열을 보내 지운다(null은 "바꾸지 않음"이다).
        update.mutate(
          { stadiumId, matchAt, durationMin, feePolicy, note },
          { onSuccess: () => navigate(`/posts/${post.id}`) },
        )
      }
      onEdit={update.reset}
    />
  )
}

type FormProps = {
  /** 고를 수 있는 팀들, 또는 바꿀 수 없는 주최 팀. */
  hosts: MyTeam[] | { id: number; name: string }
  initial?: {
    date: string
    time: string
    durationMin: number
    stadium: PickedStadium
    feePolicy: FeePolicy
    note: string
  }
  submitLabel: string
  pending: boolean
  error: Error | null
  onSubmit: (input: FormInput) => void
  /** 입력이 바뀌면 지난 제출의 서버 오류를 지운다. */
  onEdit: () => void
}

function PostForm({ hosts, initial, submitLabel, pending, error, onSubmit, onEdit }: FormProps) {
  const fixedHost = Array.isArray(hosts) ? (hosts.length === 1 ? hosts[0] : null) : hosts
  const [hostTeamId, setHostTeamId] = useState<number | null>(fixedHost?.id ?? null)
  const [date, setDate] = useState(initial?.date ?? '')
  const [time, setTime] = useState(initial?.time ?? '')
  const [durationMin, setDurationMin] = useState(initial?.durationMin ?? DEFAULT_DURATION)
  const [stadium, setStadium] = useState<PickedStadium | null>(initial?.stadium ?? null)
  const [feePolicy, setFeePolicy] = useState<FeePolicy>(initial?.feePolicy ?? 'NEGOTIABLE')
  const [note, setNote] = useState(initial?.note ?? '')
  const [errors, setErrors] = useState<PostFormErrors>({})

  /** 입력이 바뀔 때마다 지난 서버 오류를 지운다. */
  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value)
      onEdit()
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = { hostTeamId, date, time, durationMin, stadiumId: stadium?.id ?? null, feePolicy, note }
    const nextErrors = validatePostForm(values)
    setErrors(nextErrors)
    onEdit()
    if (hostTeamId !== null && stadium && Object.keys(nextErrors).length === 0) {
      onSubmit({
        hostTeamId,
        stadiumId: stadium.id,
        matchAt: fromKstInputs(date, time),
        durationMin,
        feePolicy,
        note: note.trim(),
      })
    }
  }

  const hostName = fixedHost?.name ?? (Array.isArray(hosts) ? hosts.find((team) => team.id === hostTeamId)?.name : undefined) ?? null
  const summary = previewSummary({ date, time, durationMin })

  const pick = changed((picked: Stadium) =>
    setStadium({ id: picked.id, name: picked.name, address: picked.address }),
  )

  return (
    <form className="form post-form" noValidate onSubmit={handleSubmit}>
      <PostPreview
        hostName={hostName}
        date={date}
        time={time}
        durationMin={durationMin}
        feePolicy={feePolicy}
        stadiumName={stadium?.name ?? null}
      />

      {fixedHost ? (
        <div className="field">
          <span className="field-label">주최 팀</span>
          <p className="field-value">{fixedHost.name}</p>
        </div>
      ) : (
        <div className="field">
          <label htmlFor="post-team">주최 팀</label>
          <select
            id="post-team"
            value={hostTeamId ?? ''}
            aria-invalid={errors.hostTeamId ? true : undefined}
            onChange={(event) => changed(setHostTeamId)(event.target.value ? Number(event.target.value) : null)}
          >
            <option value="">선택해 주세요</option>
            {(hosts as MyTeam[]).map((mine) => (
              <option key={mine.id} value={mine.id}>
                {mine.name}
              </option>
            ))}
          </select>
          {errors.hostTeamId && <p className="alert">{errors.hostTeamId}</p>}
        </div>
      )}

      <div className="date-row">
        <div className="field">
          <label htmlFor="post-date">날짜</label>
          <input
            id="post-date"
            type="date"
            value={date}
            aria-invalid={errors.matchAt ? true : undefined}
            onChange={(event) => changed(setDate)(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="post-time">시간</label>
          <input
            id="post-time"
            type="time"
            value={time}
            aria-invalid={errors.matchAt ? true : undefined}
            onChange={(event) => changed(setTime)(event.target.value)}
          />
        </div>
      </div>
      {errors.matchAt && <p className="alert">{errors.matchAt}</p>}

      <div className="field">
        <span className="field-label">진행 시간</span>
        <DurationStepper value={durationMin} onChange={changed(setDurationMin)} />
      </div>

      <div className="field">
        <span className="field-label">구장</span>
        <StadiumSelect value={stadium} onPick={pick} />
        {errors.stadium && <p className="alert">{errors.stadium}</p>}
      </div>

      <fieldset className="field skill-field fee-field">
        <legend>비용 분담</legend>
        <div className="skill-options">
          {FEES.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="feePolicy"
                value={value}
                checked={feePolicy === value}
                onChange={() => changed(setFeePolicy)(value)}
              />
              <span>{FEE_LABELS[value]}</span>
            </label>
          ))}
        </div>
        <p className="hint fee-hint">{FEE_HINTS[feePolicy]}</p>
      </fieldset>

      <div className="field">
        <label htmlFor="post-note">메모</label>
        <textarea
          id="post-note"
          rows={3}
          value={note}
          aria-invalid={errors.note ? true : undefined}
          onChange={(event) => changed(setNote)(event.target.value)}
        />
        <p className="hint">
          {note.trim().length}/{NOTE_MAX}
        </p>
        {errors.note && <p className="alert">{errors.note}</p>}
      </div>

      {error && (
        <p role="alert" className="alert">
          {error.message}
        </p>
      )}
      <div className="form-footer">
        <p className="form-footer-summary">
          {summary ? `${summary.dateLabel} ${summary.start} – ${summary.end} · ${FEE_LABELS[feePolicy]}` : '날짜와 시간을 정하면 요약이 보여요'}
        </p>
        <button type="submit" className="primary" disabled={pending}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
