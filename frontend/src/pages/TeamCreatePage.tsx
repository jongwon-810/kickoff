import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Member } from '../api/auth'
import { ApiError } from '../api/error'
import { useMe, useUpdateMe } from '../api/member'
import { useCreateTeam, type SkillLevel } from '../api/team'
import { BackHeader } from '../components/BackHeader'
import { TextField } from '../components/TextField'
import { phoneError } from './memberRules'
import { SEOUL_DISTRICTS, SKILL_LABELS, teamNameError } from './teamRules'

type Errors = { name?: string; region?: string; skillLevel?: string; phone?: string }

export function TeamCreatePage() {
  const { data, isError, error, refetch } = useMe()

  return (
    <>
      <BackHeader to="/teams/join" label="뒤로" />
      <header className="page-header">
        <h1>새 팀 만들기</h1>
      </header>
      <div className="page-body">
        {data ? (
          <CreateForm me={data} />
        ) : isError ? (
          <>
            <p role="alert" className="alert">
              {error.message}
            </p>
            <button type="button" onClick={() => refetch()}>
              다시 시도
            </button>
          </>
        ) : (
          <p>불러오는 중…</p>
        )}
      </div>
    </>
  )
}

function CreateForm({ me }: { me: Member }) {
  const id = useId()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const createTeam = useCreateTeam()
  const updateMe = useUpdateMe()
  const [errors, setErrors] = useState<Errors>({})
  // 팀장은 전화번호가 필요하다. 번호가 없으면 먼저 내 정보에 저장한다.
  const needsPhone = me.phone === null

  // 번호 저장과 팀 만들기를 한 번의 제출로 묶어, 어느 쪽이 진행 중이든 다시 보내지 않게 한다.
  const submit = useMutation({
    mutationFn: async (input: { team: Parameters<typeof createTeam.mutateAsync>[0]; phone?: string }) => {
      if (input.phone !== undefined) {
        // 저장되면 내 정보가 갱신돼 번호 칸이 사라진다. 팀 만들기가 실패해도 다시 저장하지 않는다.
        await updateMe.mutateAsync({ nickname: me.nickname, phone: input.phone })
      }
      return createTeam.mutateAsync(input.team)
    },
    onSuccess: (team) => navigate(`/teams/${team.id}`, { replace: true }),
    onError: (error) => {
      // 다른 곳에서 번호를 지웠다면 내 정보를 다시 불러와 번호 칸을 띄운다.
      if (error instanceof ApiError && error.code === 'PHONE_REQUIRED') {
        void queryClient.invalidateQueries({ queryKey: ['me'] })
      }
    },
  })

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '')
    const region = String(form.get('region') ?? '')
    const skillLevel = String(form.get('skillLevel') ?? '')
    const phone = needsPhone ? String(form.get('phone') ?? '') : undefined
    const nextErrors: Errors = {
      name: teamNameError(name),
      region: region ? undefined : '지역을 골라 주세요.',
      skillLevel: skillLevel ? undefined : '실력을 골라 주세요.',
      phone:
        phone === undefined
          ? undefined
          : phone.trim() === ''
            ? '전화번호를 입력해 주세요.'
            : phoneError(phone),
    }
    setErrors(nextErrors)
    submit.reset()
    if (!Object.values(nextErrors).some(Boolean)) {
      submit.mutate({
        team: { name: name.trim(), region, skillLevel: skillLevel as SkillLevel },
        phone,
      })
    }
  }

  return (
    <form className="form" noValidate onSubmit={handleSubmit}>
      <TextField label="팀 이름" name="name" autoComplete="off" error={errors.name} />

      <div className="field">
        <label htmlFor={`${id}-region`}>지역</label>
        <select
          id={`${id}-region`}
          name="region"
          defaultValue=""
          aria-invalid={errors.region ? true : undefined}
          aria-describedby={errors.region ? `${id}-region-error` : undefined}
        >
          <option value="">선택해 주세요</option>
          {SEOUL_DISTRICTS.map((district) => (
            <option key={district} value={`서울 ${district}`}>
              {district}
            </option>
          ))}
        </select>
        {errors.region && (
          <p id={`${id}-region-error`} className="alert">
            {errors.region}
          </p>
        )}
      </div>

      <fieldset
        className="field skill-field"
        aria-describedby={errors.skillLevel ? `${id}-skill-error` : undefined}
      >
        <legend>실력</legend>
        <div className="skill-options">
          {Object.entries(SKILL_LABELS).map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="skillLevel" value={value} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {errors.skillLevel && (
          <p id={`${id}-skill-error`} className="alert">
            {errors.skillLevel}
          </p>
        )}
      </fieldset>

      {needsPhone && (
        <TextField
          label="전화번호"
          name="phone"
          type="tel"
          autoComplete="tel"
          error={errors.phone}
          hint="팀장은 전화번호가 필요해요. 내 정보에 저장돼요."
        />
      )}

      {submit.isError && (
        <p role="alert" className="alert">
          {submit.error.message}
        </p>
      )}
      <button type="submit" disabled={submit.isPending}>
        팀 만들기
      </button>
    </form>
  )
}
