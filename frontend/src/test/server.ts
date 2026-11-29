import { setupServer } from 'msw/node'

/** 테스트에서 백엔드를 대신하는 가짜 서버. 각 테스트가 server.use로 응답을 정한다. */
export const server = setupServer()
