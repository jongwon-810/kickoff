/** sub가 userId인 JWT 모양의 문자열. label이 다르면 같은 회원의 다른 토큰이다. */
export function fakeToken(userId: string, label = 'signature') {
  return `${encode({ alg: 'HS256' })}.${encode({ sub: userId })}.${label}`
}

function encode(value: object) {
  return btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
