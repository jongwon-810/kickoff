// 경기 판정과 표시 문구. 서버(game/domain, game/service)의 규칙과 같게 유지한다.
import type { Game, GameDetail, GameStatus } from "../api/game";
import type { Paged } from "../api/stadium";
import type { MyTeam } from "../api/team";

/** 상대가 응답하지 않으면 제안 후 이 시간이 지나 자동 확정된다. 서버와 같다. */
export const AUTO_CONFIRM_HOURS = 72;

/** 시작까지 이 시간 안에 취소하면 취소한 팀의 당일 취소 횟수가 올라간다. 서버와 같다. */
export const LATE_CANCEL_HOURS = 24;

/** 상대 팀에 줄 수 있는 매너 점수. 서버와 같다. */
export const MANNER_SCORES = [1, 2, 3, 4, 5];

/** 경기가 끝난 뒤 평가를 남길 수 있는 기간(일). 서버와 같다. */
export const REVIEW_DAYS = 3;

/** 노쇼 신고에 반박할 수 있는 시간. 이 시간이 지나도록 반박이 없으면 노쇼로 확정된다. 서버와 같다. */
export const NO_SHOW_DISPUTE_HOURS = 72;

const HOUR_MS = 60 * 60 * 1000;

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  SCHEDULED: "예정",
  FINISHED: "종료",
  CANCELED: "취소됨",
  NO_SHOW: "노쇼",
};

/** 경기 시간(분). 글의 진행 시간과 같다. */
export function durationMin(game: Pick<Game, "matchAt" | "endAt">) {
  return (
    (new Date(game.endAt).getTime() - new Date(game.matchAt).getTime()) / 60000
  );
}

/** 끝난 시각이 지났는데 확정되지 않은 예정 경기(결과 대기). */
export function isAwaitingResult(game: Game, now: Date) {
  return (
    game.status === "SCHEDULED" &&
    new Date(game.endAt).getTime() <= now.getTime()
  );
}

/** 예정 경기를 결과 대기와 아직 끝나지 않은 경기로 나눈다. 각 묶음의 순서는 받은 순서를 따른다. */
export function splitActive<T extends Game>(games: T[], now: Date) {
  const awaiting: T[] = [];
  const upcoming: T[] = [];
  for (const game of games) {
    (isAwaitingResult(game, now) ? awaiting : upcoming).push(game);
  }
  return { awaiting, upcoming };
}

/** 반박 없는 노쇼 신고가 있는 예정 경기. 스코어를 낼 수 없고 신고받은 팀은 평가할 수 없다. */
export function isNoShowPending(
  game: Pick<GameDetail, "status" | "noShowReport">,
) {
  return (
    game.status === "SCHEDULED" &&
    game.noShowReport !== null &&
    game.noShowReport.disputedAt === null
  );
}

/** 시작까지 24시간 이내(정각 포함)면 당일 취소다. */
export function isLateCancel(game: Pick<Game, "matchAt">, now: Date) {
  return (
    new Date(game.matchAt).getTime() - now.getTime() <=
    LATE_CANCEL_HOURS * HOUR_MS
  );
}

/** "2 : 1"(홈 : 원정). 점수가 없으면 null. */
export function scoreText(game: Pick<Game, "homeScore" | "awayScore">) {
  return game.homeScore === null || game.awayScore === null
    ? null
    : `${game.homeScore} : ${game.awayScore}`;
}

/** 목록 카드와 상세에 붙이는 상태 문구. */
export function statusText(game: Game, now: Date) {
  if (game.status !== "SCHEDULED") {
    return GAME_STATUS_LABELS[game.status];
  }
  if (!isAwaitingResult(game, now)) {
    return GAME_STATUS_LABELS.SCHEDULED;
  }
  switch (game.resultStatus) {
    case "PROPOSED":
      return "스코어 확인 대기";
    case "DISPUTED":
      return "스코어 이의 제기됨";
    default:
      return "스코어 입력 대기";
  }
}

/** 스코어 입력 검사. 문제가 없으면 null, 있으면 사용자에게 보일 문구. 서버(0~99)와 같다. */
export function scoreError(home: string, away: string) {
  const values = [home.trim(), away.trim()];
  if (values.some((value) => value === "")) {
    return "두 팀의 점수를 모두 입력해 주세요.";
  }
  if (values.some((value) => !/^\d{1,2}$/.test(value))) {
    return "점수는 0부터 99까지의 정수로 입력해 주세요.";
  }
  return null;
}

/** 목록에서 여러 팀의 경기를 섞을 때, 각 경기가 우리 팀 중 어느 팀의 것인지 함께 들고 다니는 경기. */
export type MineGame = Game & { myTeam: MyTeam };

/** 한국은 일광 절약 시간이 없어 UTC+9로 고정이다. */
const KST_OFFSET_MS = 9 * HOUR_MS;
const DAY_MS = 24 * HOUR_MS;

/** 한국 시간 기준으로 며칠째인지(날짜 비교용). */
function kstDay(date: Date) {
  return Math.floor((date.getTime() + KST_OFFSET_MS) / DAY_MS);
}

/**
 * 팀별 경기 조회 결과를 한 목록으로 합친다. 두 팀 모두 우리 팀인 경기는 한 번만 넣는다.
 * order가 asc면 시작이 빠른 경기부터(예정), desc면 최근 경기부터(지난 경기).
 */
export function mergeGames(
  teams: MyTeam[],
  results: { data?: Paged<Game> }[],
  order: "asc" | "desc",
): MineGame[] {
  const seen = new Set<number>();
  const merged: MineGame[] = [];
  results.forEach((result, index) => {
    for (const game of result.data?.items ?? []) {
      if (!seen.has(game.id)) {
        seen.add(game.id);
        merged.push({ ...game, myTeam: teams[index] });
      }
    }
  });
  const sign = order === "asc" ? 1 : -1;
  return merged.sort(
    (a, b) => sign * (new Date(a.matchAt).getTime() - new Date(b.matchAt).getTime()),
  );
}

/** 우리 팀 쪽과 상대 쪽. 두 팀이 모두 우리 팀이면 홈을 우리 팀으로 본다. */
export function sides(game: Pick<Game, "home" | "away">, teamId: number) {
  return game.away.id === teamId && game.home.id !== teamId
    ? { mine: game.away, opponent: game.home, mineIsHome: false }
    : { mine: game.home, opponent: game.away, mineIsHome: true };
}

/** 우리 팀 점수 : 상대 점수. 점수가 없으면 null. */
export function myScoreText(
  game: Pick<Game, "home" | "away" | "homeScore" | "awayScore">,
  teamId: number,
) {
  if (game.homeScore === null || game.awayScore === null) {
    return null;
  }
  const { mineIsHome } = sides(game, teamId);
  return mineIsHome
    ? `${game.homeScore} : ${game.awayScore}`
    : `${game.awayScore} : ${game.homeScore}`;
}

export type Outcome = "WIN" | "DRAW" | "LOSS" | "CANCELED" | "NO_SHOW" | "DONE";

export const OUTCOME_LABELS: Record<Outcome, string> = {
  WIN: "승",
  DRAW: "무",
  LOSS: "패",
  CANCELED: "취소",
  NO_SHOW: "노쇼",
  DONE: "종료",
};

/** 지난 경기를 우리 팀 기준으로 본 결과. 점수가 없는 종료 경기는 DONE. */
export function outcomeOf(game: Game, teamId: number): Outcome {
  if (game.status === "CANCELED") {
    return "CANCELED";
  }
  if (game.status === "NO_SHOW") {
    return "NO_SHOW";
  }
  const text = myScoreText(game, teamId);
  if (text === null) {
    return "DONE";
  }
  const [mine, theirs] = text.split(" : ").map(Number);
  return mine > theirs ? "WIN" : mine < theirs ? "LOSS" : "DRAW";
}

/** 시작 전 경기 카드의 배지. 진행 중이면 "진행 중", 오늘이면 "D-Day", 아니면 "D-5"(한국 시간 날짜 기준). */
export function upcomingBadge(game: Pick<Game, "matchAt" | "endAt">, now: Date) {
  const start = new Date(game.matchAt).getTime();
  const end = new Date(game.endAt).getTime();
  if (start <= now.getTime() && now.getTime() < end) {
    return "진행 중";
  }
  const days = kstDay(new Date(game.matchAt)) - kstDay(now);
  return days <= 0 ? "D-Day" : `D-${days}`;
}

/** 경기가 끝난 뒤 지난 시간. "방금", "3시간", "2일". */
export function elapsedSinceEnd(game: Pick<Game, "endAt">, now: Date) {
  const hours = Math.floor((now.getTime() - new Date(game.endAt).getTime()) / HOUR_MS);
  if (hours < 1) {
    return "방금";
  }
  return hours < 24 ? `${hours}시간` : `${Math.floor(hours / 24)}일`;
}

/** 결과 대기 카드 위쪽 안내와 아래쪽 버튼 글자. 스코어 제안 상태에 따라 다르다. */
export function awaitingNote(game: Game, now: Date) {
  switch (game.resultStatus) {
    case "PROPOSED":
      return {
        note: `${statusText(game, now)} · 응답이 없으면 ${AUTO_CONFIRM_HOURS}시간 뒤 자동 확정`,
        cta: "스코어 확인하기",
      };
    case "DISPUTED":
      return {
        note: `${statusText(game, now)} · 새 스코어를 제안해 주세요`,
        cta: "새 스코어 제안하기",
      };
    default:
      return {
        note: `${statusText(game, now)} · 경기가 끝난 지 ${elapsedSinceEnd(game, now)}`,
        cta: "스코어 입력하기",
      };
  }
}
