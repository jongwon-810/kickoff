import type { Game, GameDetail } from "../api/game";
import { makePost } from "./postFixtures";

/** 경기 시작 2026-12-10 10:00 KST, 두 시간. 테스트는 시스템 시각을 이 앞뒤로 고정한다. */
export const GAME_START = "2026-12-10T01:00:00Z";
export const GAME_END = "2026-12-10T03:00:00Z";

const homeTeam = makePost().host;
const awayTeam = {
  id: 20,
  name: "새벽FC",
  region: "서울 강남구",
  skillLevel: "ADVANCED" as const,
  mannerScore: 4.2,
  reviewCount: 8,
  noShowCount: 0,
  lateCancelCount: 1,
};

/** 번개FC(10)가 홈, 새벽FC(20)가 원정인 예정 경기. */
export function makeGame(overrides: Partial<Game> = {}): Game {
  return {
    id: 700,
    status: "SCHEDULED",
    resultStatus: "NONE",
    matchAt: GAME_START,
    endAt: GAME_END,
    home: homeTeam,
    away: awayTeam,
    stadium: makePost().stadium,
    homeScore: null,
    awayScore: null,
    ...overrides,
  };
}

/** 새벽FC(20)의 팀장이 보는 상세. 할 수 있는 동작은 기본으로 없다. */
export function makeGameDetail(
  overrides: Partial<GameDetail> = {},
): GameDetail {
  return {
    ...makeGame(),
    postId: 1,
    resultProposedBy: null,
    resultProposedAt: null,
    canceledByTeamId: null,
    canceledAt: null,
    viewer: {
      teamId: 20,
      role: "LEADER",
      canCancel: false,
      canPropose: false,
      canConfirm: false,
      canDispute: false,
      canReview: false,
      myMannerScore: null,
      canReportNoShow: false,
      canDisputeNoShow: false,
    },
    opponentContact: null,
    noShowReport: null,
    ...overrides,
  };
}
