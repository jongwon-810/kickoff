import { describe, expect, it } from "vitest";
import { makeGame } from "../test/gameFixtures";
import { makeGameDetail } from "../test/gameFixtures";
import { makeMyTeam } from "../test/requestFixtures";
import {
  awaitingNote,
  elapsedSinceEnd,
  isLateCancel,
  isNoShowPending,
  mergeGames,
  myScoreText,
  outcomeOf,
  scoreError,
  scoreText,
  sides,
  splitActive,
  statusText,
  upcomingBadge,
} from "./gameRules";

const BEFORE = new Date("2026-12-09T00:00:00Z");
const DURING_END = new Date("2026-12-10T03:00:00Z");

describe("splitActive", () => {
  it("종료 시각이 지난 예정 경기만 결과 대기로 나누고 순서를 유지한다", () => {
    const waitingA = makeGame({
      id: 1,
      matchAt: "2026-12-01T01:00:00Z",
      endAt: "2026-12-01T03:00:00Z",
    });
    const upcoming = makeGame({ id: 2 });
    const waitingB = makeGame({
      id: 3,
      matchAt: "2026-12-02T01:00:00Z",
      endAt: "2026-12-02T03:00:00Z",
    });

    const result = splitActive([waitingA, upcoming, waitingB], BEFORE);

    expect(result.awaiting.map((game) => game.id)).toEqual([1, 3]);
    expect(result.upcoming.map((game) => game.id)).toEqual([2]);
    // 종료 시각 정각부터 결과 대기다.
    expect(
      splitActive([upcoming], DURING_END).awaiting.map((game) => game.id),
    ).toEqual([2]);
  });

  it("진행 중인 경기는 아직 예정이다", () => {
    const live = makeGame({ id: 9 });

    const result = splitActive([live], new Date("2026-12-10T02:00:00Z"));

    expect(result.upcoming.map((game) => game.id)).toEqual([9]);
    expect(result.awaiting).toEqual([]);
  });
});

describe("isLateCancel", () => {
  it("시작 24시간 정각 전부터는 당일 취소이고 그보다 이르면 아니다", () => {
    expect(
      isLateCancel(
        { matchAt: "2026-12-10T01:00:00Z" },
        new Date("2026-12-09T01:00:00Z"),
      ),
    ).toBe(true);
    expect(
      isLateCancel(
        { matchAt: "2026-12-10T01:00:00Z" },
        new Date("2026-12-09T00:59:00Z"),
      ),
    ).toBe(false);
  });
});

describe("scoreText", () => {
  it('점수가 없으면 null이고 있으면 "홈 : 원정"이다', () => {
    expect(scoreText(makeGame())).toBeNull();
    expect(scoreText(makeGame({ homeScore: 2, awayScore: 1 }))).toBe("2 : 1");
  });
});

describe("statusText", () => {
  it("상태와 결과 단계에 맞는 문구를 준다", () => {
    expect(statusText(makeGame(), BEFORE)).toBe("예정");
    expect(statusText(makeGame(), DURING_END)).toBe("스코어 입력 대기");
    expect(statusText(makeGame({ resultStatus: "PROPOSED" }), DURING_END)).toBe(
      "스코어 확인 대기",
    );
    expect(statusText(makeGame({ resultStatus: "DISPUTED" }), DURING_END)).toBe(
      "스코어 이의 제기됨",
    );
    expect(
      statusText(
        makeGame({ status: "FINISHED", resultStatus: "CONFIRMED" }),
        DURING_END,
      ),
    ).toBe("종료");
    expect(statusText(makeGame({ status: "CANCELED" }), BEFORE)).toBe("취소됨");
  });
});

describe("scoreError", () => {
  it("0부터 99까지의 정수만 받고 비었거나 소수·음수·큰 수는 문구를 돌려준다", () => {
    expect(scoreError("0", "99")).toBeNull();
    expect(scoreError("2", "1")).toBeNull();
    expect(scoreError("", "1")).toBe("두 팀의 점수를 모두 입력해 주세요.");
    expect(scoreError("2", "  ")).toBe("두 팀의 점수를 모두 입력해 주세요.");
    expect(scoreError("-1", "1")).toBe(
      "점수는 0부터 99까지의 정수로 입력해 주세요.",
    );
    expect(scoreError("1.5", "1")).toBe(
      "점수는 0부터 99까지의 정수로 입력해 주세요.",
    );
    expect(scoreError("100", "1")).toBe(
      "점수는 0부터 99까지의 정수로 입력해 주세요.",
    );
    expect(scoreError("1e1", "1")).toBe(
      "점수는 0부터 99까지의 정수로 입력해 주세요.",
    );
  });
});

describe("isNoShowPending", () => {
  const report = {
    reportedByTeamId: 10,
    reportedAt: "2026-12-10T01:30:00Z",
    disputeDeadline: "2026-12-13T01:30:00Z",
    disputedAt: null,
  };

  it("예정 경기에 반박 없는 신고가 있을 때만 대기 중이다", () => {
    expect(isNoShowPending(makeGameDetail({ noShowReport: report }))).toBe(
      true,
    );
    expect(isNoShowPending(makeGameDetail())).toBe(false);
    expect(
      isNoShowPending(
        makeGameDetail({
          noShowReport: { ...report, disputedAt: "2026-12-10T02:00:00Z" },
        }),
      ),
    ).toBe(false);
    expect(
      isNoShowPending(
        makeGameDetail({ status: "NO_SHOW", noShowReport: report }),
      ),
    ).toBe(false);
  });
});

describe("mergeGames", () => {
  const teamA = makeMyTeam({ id: 10, name: "번개FC" });
  const teamB = makeMyTeam({ id: 20, name: "새벽FC" });
  const paged = (items: ReturnType<typeof makeGame>[]) => ({
    items,
    page: 0,
    size: 50,
    totalElements: items.length,
  });

  it("팀별 결과를 시작 시각 순으로 섞고 각 경기에 우리 팀을 붙인다", () => {
    const late = makeGame({ id: 1, matchAt: "2026-12-20T01:00:00Z" });
    const early = makeGame({ id: 2, matchAt: "2026-12-12T01:00:00Z" });
    const middle = makeGame({ id: 3, matchAt: "2026-12-15T01:00:00Z" });

    const asc = mergeGames([teamA, teamB], [{ data: paged([late]) }, { data: paged([early, middle]) }], "asc");
    const desc = mergeGames([teamA, teamB], [{ data: paged([late]) }, { data: paged([early, middle]) }], "desc");

    expect(asc.map((game) => game.id)).toEqual([2, 3, 1]);
    expect(desc.map((game) => game.id)).toEqual([1, 3, 2]);
    expect(asc.find((game) => game.id === 1)?.myTeam.id).toBe(10);
    expect(asc.find((game) => game.id === 2)?.myTeam.id).toBe(20);
  });

  it("두 팀이 모두 우리 팀인 경기는 한 번만 넣고 아직 못 받은 팀은 건너뛴다", () => {
    const shared = makeGame({ id: 7 });

    const result = mergeGames([teamA, teamB], [{ data: paged([shared]) }, { data: paged([shared]) }], "asc");
    const pending = mergeGames([teamA, teamB], [{}, { data: paged([shared]) }], "asc");

    expect(result).toHaveLength(1);
    expect(result[0].myTeam.id).toBe(10);
    expect(pending.map((game) => game.myTeam.id)).toEqual([20]);
  });
});

describe("우리 팀 기준 점수와 결과", () => {
  // 번개FC(10)가 홈, 새벽FC(20)가 원정이다.
  const win = makeGame({ status: "FINISHED", resultStatus: "CONFIRMED", homeScore: 3, awayScore: 1 });

  it("sides는 우리 팀과 상대를 가른다", () => {
    expect(sides(win, 10).opponent.id).toBe(20);
    expect(sides(win, 20).mine.id).toBe(20);
    expect(sides(win, 20).mineIsHome).toBe(false);
  });

  it("myScoreText는 우리 팀 점수를 앞에 둔다", () => {
    expect(myScoreText(win, 10)).toBe("3 : 1");
    expect(myScoreText(win, 20)).toBe("1 : 3");
    expect(myScoreText(makeGame(), 10)).toBeNull();
  });

  it("outcomeOf는 승무패와 취소·노쇼를 가른다", () => {
    const draw = makeGame({ status: "FINISHED", homeScore: 2, awayScore: 2 });

    expect(outcomeOf(win, 10)).toBe("WIN");
    expect(outcomeOf(win, 20)).toBe("LOSS");
    expect(outcomeOf(draw, 10)).toBe("DRAW");
    expect(outcomeOf(makeGame({ status: "CANCELED" }), 10)).toBe("CANCELED");
    expect(outcomeOf(makeGame({ status: "NO_SHOW" }), 10)).toBe("NO_SHOW");
    expect(outcomeOf(makeGame({ status: "FINISHED" }), 10)).toBe("DONE");
  });
});

describe("upcomingBadge", () => {
  // 경기는 2026-12-10 10:00~12:00 (한국 시간).
  const game = makeGame();

  it("한국 시간 날짜로 D-day를 센다", () => {
    expect(upcomingBadge(game, new Date("2026-12-05T00:00:00Z"))).toBe("D-5");
    expect(upcomingBadge(game, new Date("2026-12-09T14:59:00Z"))).toBe("D-1");
    // UTC로는 12월 9일이지만 한국 시간으로는 이미 12월 10일 00:00이다.
    expect(upcomingBadge(game, new Date("2026-12-09T15:00:00Z"))).toBe("D-Day");
  });

  it("시작 정각부터 종료 전까지는 진행 중이다", () => {
    expect(upcomingBadge(game, new Date("2026-12-10T01:00:00Z"))).toBe("진행 중");
    expect(upcomingBadge(game, new Date("2026-12-10T02:59:00Z"))).toBe("진행 중");
    expect(upcomingBadge(game, new Date("2026-12-10T00:59:00Z"))).toBe("D-Day");
  });
});

describe("elapsedSinceEnd와 awaitingNote", () => {
  const game = makeGame();

  it("끝난 뒤 지난 시간을 시간·일로 말한다", () => {
    expect(elapsedSinceEnd(game, new Date("2026-12-10T03:30:00Z"))).toBe("방금");
    expect(elapsedSinceEnd(game, new Date("2026-12-10T06:00:00Z"))).toBe("3시간");
    expect(elapsedSinceEnd(game, new Date("2026-12-12T04:00:00Z"))).toBe("2일");
  });

  it("스코어 제안 상태마다 안내와 버튼 글자가 다르다", () => {
    const now = new Date("2026-12-11T04:00:00Z");

    expect(awaitingNote(game, now)).toEqual({ note: "경기가 끝난 지 1일 지났어요", cta: "스코어 입력" });
    expect(awaitingNote(game, new Date("2026-12-10T03:30:00Z")).note).toBe("방금 경기가 끝났어요");
    expect(awaitingNote({ ...game, resultStatus: "PROPOSED" }, now)).toEqual({
      note: "답이 없으면 72시간 뒤 자동 확정돼요",
      cta: "스코어 확인",
    });
    expect(awaitingNote({ ...game, resultStatus: "DISPUTED" }, now)).toEqual({
      note: "스코어에 이의가 제기됐어요",
      cta: "새 스코어 제안",
    });
  });
});
