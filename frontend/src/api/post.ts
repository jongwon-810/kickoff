import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client";
import type { Paged } from "./stadium";
import type { SkillLevel } from "./team";
import { useSession, useSessionUserId } from "./useSession";

export type FeePolicy = "SPLIT" | "HOST" | "GUEST" | "NEGOTIABLE";
export type PostSort = "TIME" | "DISTANCE" | "MANNER";
/** EXPIRED는 시작 시각이 지날 때까지 수락되지 않아 서버가 마감한 글이다. */
export type PostStatus = "OPEN" | "CLOSED" | "CANCELED" | "EXPIRED";

/** 주최 팀. 매너 점수는 평가가 없으면 null이다. */
export type PostHost = {
  id: number;
  name: string;
  region: string;
  skillLevel: SkillLevel;
  mannerScore: number | null;
  reviewCount: number;
  noShowCount: number;
  lateCancelCount: number;
};

export type PostStadium = {
  id: number;
  name: string;
  address: string;
  region: string;
  latitude: number;
  longitude: number;
};

/** 모집글 한 건. distanceMeters는 목록에서 기준 위치를 보냈을 때, canManage는 상세와 쓰기 응답에만 있다. */
export type Post = {
  id: number;
  status: PostStatus;
  /** UTC ISO 시각. 화면에는 한국 시간으로 보여 준다. */
  matchAt: string;
  durationMin: number;
  format: "ELEVEN";
  feePolicy: FeePolicy;
  note: string | null;
  host: PostHost;
  stadium: PostStadium;
  distanceMeters?: number;
  canManage?: boolean;
  /** 받은 신청 수(취소 제외). 상세 응답에만 있다. */
  requestCount?: number;
};

/** 우리 팀 글 목록의 한 건. 받은 신청 수는 취소한 신청을 뺀 값이고, pendingCount는 그중 답하지 않은 수다. */
export type TeamPost = Post & {
  requestCount: number;
  pendingCount: number;
};

export type PostFilters = {
  /** 한국 시간 날짜 "yyyy-MM-dd". */
  date: string | null;
  /** 구장의 지역, "서울 중구" 형식. */
  region: string | null;
  skillLevel: SkillLevel | null;
  sort: PostSort;
  /** 기준 위치. 거리를 보여 주고 거리순 정렬에 쓴다. */
  origin: { lat: number; lng: number };
  /** 이 팀들이 올린 글은 뺀다(우리 팀 글 숨기기). 비어 있으면 모두 보인다. */
  excludeTeamIds: number[];
};

export type PostInput = {
  hostTeamId: number;
  stadiumId: number;
  matchAt: string;
  durationMin: number;
  feePolicy: FeePolicy;
  note: string | null;
};
/** 수정은 주최 팀을 바꿀 수 없고, 보내지 않은 항목은 그대로다. */
export type PostUpdate = Partial<Omit<PostInput, "hostTeamId">>;

/** 한 번에 받는 글 수. 더 있으면 "더 보기"로 다음 쪽을 이어 붙인다. */
export const POST_PAGE_SIZE = 10;

/** 모집글 조회 키는 모두 'posts'로 시작해, 글이 바뀌면 all 하나로 다시 불러온다. */
export const postKeys = {
  all: ["posts"],
  list: (filters: PostFilters) => ["posts", "list", filters],
  /** 한 팀이 올린 글. 신청이 바뀌면 건수가 달라져 신청 조회 키(requests)도 함께 다시 불러온다. */
  forTeam: (teamId: number, userId: string | null) => ["posts", "team", teamId, userId],
  /** 상세에는 내가 관리할 수 있는지(canManage)가 담겨, 어떤 회원으로 받았는지도 키에 둔다. */
  detail: (id: number, userId: string | null) => ["posts", id, userId],
};

/** 모집 중인 글 목록. 비어 있는 필터는 보내지 않는다. enabled가 false면 조건이 갖춰질 때까지 기다린다. */
export function usePosts(filters: PostFilters, options: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: postKeys.list(filters),
    enabled: options.enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { date, region, skillLevel, sort, origin, excludeTeamIds } = filters;
      const response = await apiClient.get<Paged<Post>>("/posts", {
        params: {
          sort,
          lat: origin.lat,
          lng: origin.lng,
          page: pageParam,
          size: POST_PAGE_SIZE,
          ...(date && { date }),
          ...(region && { region }),
          ...(skillLevel && { skillLevel }),
          ...(excludeTeamIds.length > 0 && { excludeTeamIds: excludeTeamIds.join(",") }),
        },
        signal,
      });
      return response.data;
    },
    getNextPageParam: (last) => ((last.page + 1) * last.size < last.totalElements ? last.page + 1 : undefined),
  });
}

/** 팀의 글 목록을 한 번에 받는 건수. 서버 상한이다. */
export const TEAM_POST_PAGE_SIZE = 50;

/** 내가 팀장·운영진인 팀의 글들(모집 중 + 최근 30일 안의 마감). 팀마다 요청 하나씩이라 한 팀이 실패해도 나머지는 보인다. */
export function useTeamsPosts(teamIds: number[]) {
  const userId = useSessionUserId();
  return useQueries({
    queries: teamIds.map((teamId) => ({
      queryKey: postKeys.forTeam(teamId, userId),
      queryFn: async ({ signal }: { signal?: AbortSignal }) => {
        const response = await apiClient.get<Paged<TeamPost>>(`/teams/${teamId}/posts`, {
          params: { size: TEAM_POST_PAGE_SIZE },
          signal,
        });
        return response.data;
      },
    })),
  });
}

/**
 * 모집글 상세. 로그인하지 않아도 보이지만, 로그인했으면 canManage가 온다.
 * 새로고침 직후에는 토큰을 되찾는 중이라, 확인이 끝나기 전에 요청하면 비로그인으로 받아 관리 버튼이 빠진다.
 * 그래서 로그인 상태가 정해진 뒤에 요청한다.
 */
export function usePost(id: number) {
  const status = useSession();
  const userId = useSessionUserId();
  return useQuery({
    queryKey: postKeys.detail(id, userId),
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<Post>(`/posts/${id}`, { signal });
      return response.data;
    },
    enabled: status !== "loading",
  });
}

/** 글을 올린다. 성공하면 목록과 상세를 다시 불러온다. */
export function useCreatePost() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: PostInput) => {
      const response = await apiClient.post<Post>("/posts", input);
      return response.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: postKeys.all }),
  });
}

export function useUpdatePost(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: PostUpdate) => {
      const response = await apiClient.patch<Post>(`/posts/${id}`, input);
      return response.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: postKeys.all }),
  });
}

/** 글을 삭제한다(서버에서는 삭제됨 상태로 바뀐다). */
export function useDeletePost(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient.delete(`/posts/${id}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: postKeys.all }),
  });
}
