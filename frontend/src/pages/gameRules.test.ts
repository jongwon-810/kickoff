import { describe, expect, it } from "vitest";
import { makeGame } from "../test/gameFixtures";
import { makeGameDetail } from "../test/gameFixtures";
import {
  isLateCancel,
  isNoShowPending,
  scoreError,
  scoreText,
  splitActive,
  statusText,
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
