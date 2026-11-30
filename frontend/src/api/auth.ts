import { useMutation } from '@tanstack/react-query'
import { apiClient, withAuthLock } from './client'
import { session } from './session'

export type Member = { id: number; email: string; nickname: string; phone: string | null }

type LoginInput = { email: string; password: string }
type SignupInput = LoginInput & { nickname: string; phone?: string }

export function useLogin() {
  return useMutation({
    mutationFn: (input: LoginInput) =>
      // 진행 중인 재발급이 끝난 뒤에 보내서, 늦은 응답이 로그인 결과를 덮지 않게 한다.
      withAuthLock(async () => {
        const response = await apiClient.post<{ accessToken: string }>('/auth/login', input)
        session.start(response.data.accessToken)
      }),
  })
}

export function useLogout() {
  return useMutation({
    mutationFn: () =>
      withAuthLock(async () => {
        await apiClient.post('/auth/logout')
        // 서버가 Refresh 토큰을 지운 뒤에만 로그아웃한다. 실패하면 쿠키가 남아 다시 로그인되기 때문이다.
        session.end()
      }),
  })
}

export function useSignup() {
  return useMutation({
    mutationFn: async (input: SignupInput) => {
      const response = await apiClient.post<Member>('/auth/signup', input)
      return response.data
    },
  })
}
