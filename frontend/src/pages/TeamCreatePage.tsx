import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Member } from '../api/auth'
import { ApiError } from '../api/error'
import { useMe, useUpdateMe } from '../api/member'
import { useCreateTeam, type SkillLevel } from '../api/team'
import { BackHeader } from '../components/BackHeader'
import { TeamFields } from '../components/TeamFields'
import { TextField } from '../components/TextField'
import { phoneError } from './memberRules'
import { readTeamForm } from './teamRules'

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
    onSuccess: (team) => navigate(`/me/teams/${team.id}`, { replace: true }),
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
    const { values, errors: teamErrors } = readTeamForm(form)
    const phone = needsPhone ? String(form.get('phone') ?? '') : undefined
    const nextErrors: Errors = {
      ...teamErrors,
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
        team: { name: values.name, region: values.region, skillLevel: values.skillLevel as SkillLevel },
        phone,
      })
    }
  }

  return (
    <form className="form" noValidate onSubmit={handleSubmit}>
      <TeamFields errors={errors} />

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
