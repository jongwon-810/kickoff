import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "./client";
import { postKeys, type Post, type PostHost } from "./post";
import type { Paged } from "./stadium";
import { teamKeys, type TeamRole } from "./team";
import { useSessionUserId } from "./useSession";

export type GameStatus = "SCHEDULED" | "FINISHED" | "CANCELED" | "NO_SHOW";
export type ResultStatus = "NONE" | "PROPOSED" | "DISPUTED" | "CONFIRMED";
/** ACTIVE는 예정 경기(끝났지만 결과가 확정되지 않은 경기 포함), PAST는 끝났거나 취소된 경기. */
export type GameScope = "ACTIVE" | "PAST";

/** 경기 목록의 한 건. 전화번호는 오지 않는다. */
export type Game = {
  id: number;
  status: GameStatus;
  resultStatus: ResultStatus;
  /** UTC ISO 시각. */
  matchAt: string;
  endAt: string;
  home: PostHost;
  away: PostHost;
  stadium: Post["stadium"];
  homeScore: number | null;
  awayScore: number | null;
};

/** 보는 사람이 속한 팀과 그 팀에서의 역할, 지금 할 수 있는 동작. 서버가 계산해서 준다. */
export type GameViewer = {
  teamId: number;
  role: TeamRole;
  canCancel: boolean;
  canPropose: boolean;
  canConfirm: boolean;
  canDispute: boolean;
  /** 내가 팀장이고 평가 기간 안이며 우리 팀이 아직 안 썼다. */
  canReview: boolean;
  /** 우리 팀이 상대에게 남긴 매너 점수. 받은 점수는 오지 않는다. 노쇼를 신고한 팀도 null이다. */
  myMannerScore: number | null;
  /** 내가 팀장이고 시작한 경기이며 스코어가 없고 아직 신고가 없다. */
  canReportNoShow: boolean;
  /** 내가 신고받은 팀의 팀장이고 반박 기간 안이다. */
  canDisputeNoShow: boolean;
};

/** 경기의 노쇼 신고. 마감 시각 정각부터는 반박할 수 없고, 반박이 없으면 노쇼로 확정된다. */
export type NoShowReport = {
  /** 신고한 팀 id. 노쇼가 된 쪽은 상대 팀이다. */
  reportedByTeamId: number;
  reportedAt: string;
  disputeDeadline: string;
  disputedAt: string | null;
};

export type GameDetail = Game & {
  postId: number;
  /** 마지막으로 스코어를 제안한 팀 id. */
  resultProposedBy: number | null;
  resultProposedAt: string | null;
  canceledByTeamId: number | null;
  canceledAt: string | null;
  viewer: GameViewer;
  /** 상대 팀장 연락처. 볼 수 없는 사람이거나 기간이 지났으면 null. */
  opponentContact: { nickname: string; phone: string } | null;
  noShowReport: NoShowReport | null;
};

/** 한 번에 받는 건수. 서버 상한이다. */
export const GAME_PAGE_SIZE = 50;

/** 경기 조회 키는 모두 'games'로 시작해, 경기가 바뀌면 all 하나로 다시 불러온다. 회원마다 달라 회원 id를 키에 둔다. */
export const gameKeys = {
  all: ["games"],
  forTeam: (teamId: number, scope: GameScope, userId: string | null) => [
    "games",
    "team",
    teamId,
    scope,
    userId,
  ],
  detail: (id: number, userId: string | null) => [
    "games",
    "detail",
    id,
    userId,
  ],
};

/**
 * 내 팀들의 경기(팀원만 볼 수 있다). 팀마다 요청 하나씩이라 한 팀이 실패해도 나머지는 그대로 보인다.
 * 결과는 teamIds와 같은 순서다.
 */
export function useTeamsGames(teamIds: number[], scope: GameScope) {
  const userId = useSessionUserId();
  return useQueries({
    queries: teamIds.map((teamId) => ({
      queryKey: gameKeys.forTeam(teamId, scope, userId),
      queryFn: async ({ signal }: { signal?: AbortSignal }) => {
        const response = await apiClient.get<Paged<Game>>(
          `/teams/${teamId}/games`,
          {
            params: { scope, size: GAME_PAGE_SIZE },
            signal,
          },
        );
        return response.data;
      },
    })),
  });
}

/** 경기 상세. 두 팀의 팀원만 볼 수 있다. */
export function useGame(id: number) {
  const userId = useSessionUserId();
  return useQuery({
    queryKey: gameKeys.detail(id, userId),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<GameDetail>(`/games/${id}`, {
        signal,
      });
      return response.data;
    },
  });
}

/**
 * 경기가 바뀌면 경기 목록·상세와 모집글(주최 팀의 당일 취소 횟수가 글에 보인다)을 다시 불러온다.
 * 실패했을 때도(상대가 먼저 바꿨을 수 있다) 같이 다시 불러와 화면이 서버와 어긋나지 않게 한다.
 */
export function useRefreshGames() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: gameKeys.all }),
      queryClient.invalidateQueries({ queryKey: postKeys.all }),
    ]);
}

/** 시작 전의 경기를 취소한다(두 팀 중 한 팀의 팀장). 행은 남고 상태만 바뀐다. */
export function useCancelGame(gameId: number) {
  const refresh = useRefreshGames();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post(`/games/${gameId}/cancel`);
    },
    onSettled: refresh,
  });
}

/** 끝난 경기의 스코어를 제안한다(두 팀 중 한 팀의 팀장). 이의 중인 경기에는 어느 쪽이든 다시 제안할 수 있다. */
export function useProposeResult(gameId: number) {
  const refresh = useRefreshGames();
  return useMutation({
    mutationFn: async (score: { homeScore: number; awayScore: number }) => {
      await apiClient.post(`/games/${gameId}/result`, score);
    },
    onSettled: refresh,
  });
}

/** 상대가 제안한 스코어를 확인해 확정한다. */
export function useConfirmResult(gameId: number) {
  const refresh = useRefreshGames();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post(`/games/${gameId}/result/confirm`);
    },
    onSettled: refresh,
  });
}

/** 상대가 제안한 스코어에 이의를 낸다. */
export function useDisputeResult(gameId: number) {
  const refresh = useRefreshGames();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post(`/games/${gameId}/result/dispute`);
    },
    onSettled: refresh,
  });
}

/** 시작한 경기의 상대 팀을 노쇼로 신고한다(두 팀 중 한 팀의 팀장). 상대가 72시간 안에 반박하지 않으면 노쇼로 확정된다. */
export function useReportNoShow(gameId: number) {
  const refresh = useRefreshGames();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post(`/games/${gameId}/no-show`);
    },
    onSettled: refresh,
  });
}

/** 신고받은 팀의 팀장이 노쇼 신고에 반박한다. 반박하면 아무것도 집계하지 않는다. */
export function useDisputeNoShow(gameId: number) {
  const refresh = useRefreshGames();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post(`/games/${gameId}/no-show/dispute`);
    },
    onSettled: refresh,
  });
}

/** 끝난 경기의 상대 팀에 매너 점수(1~5)를 한 번 남긴다(두 팀 중 한 팀의 팀장). 상대 팀 평판이 바뀌므로 팀 조회도 다시 불러온다. */
export function useReviewGame(gameId: number) {
  const refresh = useRefreshGames();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (mannerScore: number) => {
      await apiClient.post(`/games/${gameId}/review`, { mannerScore });
    },
    onSettled: () =>
      Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: teamKeys.all }),
      ]),
  });
}
