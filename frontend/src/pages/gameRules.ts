// 경기 판정과 표시 문구. 서버(game/domain, game/service)의 규칙과 같게 유지한다.
import type { Game, GameDetail, GameStatus } from "../api/game";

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
export function splitActive(games: Game[], now: Date) {
  const awaiting: Game[] = [];
  const upcoming: Game[] = [];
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
