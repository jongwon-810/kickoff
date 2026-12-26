import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameDetail } from "../api/game";
import type { MapStadium } from "../components/StadiumMap";
import { makeGameDetail } from "../test/gameFixtures";
import { renderRoute } from "../test/renderRoute";
import { server } from "../test/server";
import { fakeToken } from "../test/token";

// 지도는 카카오 SDK가 필요해 가짜로 바꾼다. 받은 값만 화면에 드러낸다.
vi.mock("../components/StadiumMap", () => ({
  StadiumMap: (props: { stadiums: MapStadium[] }) => (
    <div
      data-testid="map"
      data-names={props.stadiums.map((s) => s.name).join(",")}
    />
  ),
}));

function loginWith(
  detail: GameDetail | { status: number; code: string; message: string },
) {
  server.use(
    http.post("*/api/v1/auth/reissue", () =>
      HttpResponse.json({ accessToken: fakeToken("2"), expiresIn: 1800 }),
    ),
    http.get("*/api/v1/members/me/teams", () => HttpResponse.json([])),
    http.get("*/api/v1/games/700", () =>
      "code" in detail
        ? HttpResponse.json(
            { code: detail.code, message: detail.message },
            { status: detail.status },
          )
        : HttpResponse.json(detail),
    ),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-08T00:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("경기 상세", () => {
  it("일시 구장 두 팀의 평판 상태를 보여 준다", async () => {
    loginWith(makeGameDetail());

    renderRoute("/games/700");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "경기 상세",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("12월 10일 목요일")).toBeInTheDocument();
    expect(screen.getByText(/^10:00 – /)).toBeInTheDocument();
    expect(screen.getByText("손기정체육공원")).toBeInTheDocument();
    expect(screen.getByText("서울특별시 중구 청파로 456")).toBeInTheDocument();
    expect(screen.getByTestId("map")).toHaveAttribute(
      "data-names",
      "손기정체육공원",
    );
    expect(screen.getByRole("button", { name: /번개FC/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /새벽FC/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /번개FC/ }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("번개FC");
    expect(screen.getByText("4.6")).toBeInTheDocument();
    expect(screen.getByText("4.2")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("예정");
  });

  it("연락처가 있으면 상대 팀장 닉네임과 전화번호를 tel 링크로 보여 준다", async () => {
    loginWith(
      makeGameDetail({
        opponentContact: { nickname: "정주최", phone: "01044443333" },
      }),
    );

    renderRoute("/games/700");

    const section = await screen.findByRole("region", { name: "상대 연락처" });
    expect(within(section).getByText("정주최")).toBeInTheDocument();
    expect(
      within(section).getByRole("link", { name: "전화하기" }),
    ).toHaveAttribute("href", "tel:01044443333");
  });

  it("연락처가 없으면 연락처 상자가 없다", async () => {
    loginWith(makeGameDetail({ opponentContact: null }));

    renderRoute("/games/700");

    await screen.findByRole("heading", { level: 1, name: "경기 상세" });
    expect(
      screen.queryByRole("region", { name: "상대 연락처" }),
    ).not.toBeInTheDocument();
  });

  it("취소된 경기는 취소한 팀과 시각을 알려 준다", async () => {
    loginWith(
      makeGameDetail({
        status: "CANCELED",
        canceledByTeamId: 10,
        canceledAt: "2026-12-07T01:00:00Z",
      }),
    );

    renderRoute("/games/700");

    expect(
      await screen.findByText("취소한 팀: 번개FC · 12/7 월 10:00"),
    ).toBeInTheDocument();
  });

  it("확정된 경기는 최종 스코어를 보여 준다", async () => {
    loginWith(
      makeGameDetail({
        status: "FINISHED",
        resultStatus: "CONFIRMED",
        homeScore: 2,
        awayScore: 1,
      }),
    );

    renderRoute("/games/700");

    expect(await screen.findByText("확정")).toBeInTheDocument();
    expect(screen.getByText("1 : 2")).toBeInTheDocument();
  });

  it("끝났지만 결과가 없는 경기는 스코어를 입력해 달라고 알린다", async () => {
    vi.setSystemTime(new Date("2026-12-10T05:00:00Z"));
    loginWith(makeGameDetail());

    renderRoute("/games/700");

    expect(
      await screen.findByText(/스코어를 기다리고 있어요/),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("스코어 입력 대기");
  });

  it("없는 경기는 찾을 수 없다고 하고, 권한이 없으면 그렇게 알려 준다", async () => {
    loginWith({
      status: 404,
      code: "NOT_FOUND",
      message: "대상을 찾을 수 없습니다.",
    });
    renderRoute("/games/700");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "경기를 찾을 수 없어요",
      }),
    ).toBeInTheDocument();
  });

  it("두 팀의 팀원이 아니면 볼 수 없다고 알려 준다", async () => {
    loginWith({ status: 403, code: "FORBIDDEN", message: "권한이 없습니다." });
    renderRoute("/games/700");
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "볼 수 없는 경기예요",
      }),
    ).toBeInTheDocument();
  });
});

describe("경기 취소", () => {
  const cancelable = (overrides: Partial<GameDetail> = {}) =>
    makeGameDetail({
      viewer: {
        teamId: 20,
        role: "LEADER",
        canCancel: true,
        canPropose: false,
        canConfirm: false,
        canDispute: false,
        canReview: false,
        myMannerScore: null,
        canReportNoShow: false,
        canDisputeNoShow: false,
      },
      ...overrides,
    });

  it("canCancel이 true면 경기 취소 버튼이 있고 false면 없다", async () => {
    loginWith(cancelable());
    const { unmount } = renderRoute("/games/700");
    expect(
      await screen.findByRole("button", { name: "경기 취소" }),
    ).toBeInTheDocument();
    unmount();

    loginWith(makeGameDetail());
    renderRoute("/games/700");
    await screen.findByRole("heading", { level: 1, name: "경기 상세" });
    expect(
      screen.queryByRole("button", { name: "경기 취소" }),
    ).not.toBeInTheDocument();
  });

  it("취소를 누르면 확인 패널이 뜨고 24시간보다 이르면 되돌릴 수 없다는 안내만 보인다", async () => {
    loginWith(cancelable());
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "경기 취소" }),
    );

    const panel = screen.getByRole("alertdialog", {
      name: "경기를 취소할까요?",
    });
    expect(panel).toHaveAccessibleDescription("취소하면 되돌릴 수 없어요.");
  });

  it("시작까지 24시간 이내면 당일 취소 횟수가 올라간다고 먼저 알린다", async () => {
    vi.setSystemTime(new Date("2026-12-09T12:00:00Z"));
    loginWith(cancelable());
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "경기 취소" }),
    );

    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      "시작 24시간 이내에 취소하면 우리 팀의 당일 취소 횟수가 올라가요. 취소하면 되돌릴 수 없어요.",
    );
  });

  it("확인하면 POST가 가고 성공하면 취소된 경기로 바뀐다", async () => {
    let detail = cancelable();
    let asked = false;
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/cancel", () => {
        asked = true;
        detail = makeGameDetail({
          status: "CANCELED",
          canceledByTeamId: 20,
          canceledAt: "2026-12-08T00:00:00Z",
        });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "경기 취소" }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "경기 취소",
      }),
    );

    expect(await screen.findByText(/취소한 팀: 새벽FC/)).toBeInTheDocument();
    expect(asked).toBe(true);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "경기 취소" }),
    ).not.toBeInTheDocument();
  });

  it("서버가 거절하면 패널 안에 서버 문구를 보이고 패널을 닫지 않는다", async () => {
    loginWith(cancelable());
    server.use(
      http.post("*/api/v1/games/700/cancel", () =>
        HttpResponse.json(
          {
            code: "GAME_ALREADY_STARTED",
            message: "이미 시작한 경기는 취소할 수 없습니다.",
          },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "경기 취소" }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "경기 취소",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "이미 시작한 경기는 취소할 수 없습니다.",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("패널에서 취소하면 아무것도 보내지 않고 닫는다", async () => {
    let asked = false;
    loginWith(cancelable());
    server.use(
      http.post("*/api/v1/games/700/cancel", () => {
        asked = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "경기 취소" }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "취소",
      }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(asked).toBe(false);
  });
});

describe("스코어", () => {
  const ended = () => vi.setSystemTime(new Date("2026-12-10T05:00:00Z"));
  const viewer = (
    overrides: Partial<GameDetail["viewer"]> = {},
  ): GameDetail["viewer"] => ({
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
    ...overrides,
  });

  it("canPropose면 두 팀 점수 입력과 제안 버튼이 있고 아니면 없다", async () => {
    ended();
    loginWith(makeGameDetail({ viewer: viewer({ canPropose: true }) }));
    const { unmount } = renderRoute("/games/700");
    expect(await screen.findByLabelText("번개FC 점수")).toBeInTheDocument();
    expect(screen.getByLabelText("새벽FC 점수")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "스코어 제안" }),
    ).toBeInTheDocument();
    unmount();

    loginWith(makeGameDetail());
    renderRoute("/games/700");
    await screen.findByRole("heading", { level: 1, name: "경기 상세" });
    expect(screen.queryByLabelText("번개FC 점수")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "스코어 제안" }),
    ).not.toBeInTheDocument();
  });

  it("잘못된 점수는 보내지 않고 문구를 보인다", async () => {
    ended();
    let asked = false;
    loginWith(makeGameDetail({ viewer: viewer({ canPropose: true }) }));
    server.use(
      http.post("*/api/v1/games/700/result", () => {
        asked = true;
        return HttpResponse.json(makeGameDetail());
      }),
    );
    renderRoute("/games/700");

    await userEvent.type(await screen.findByLabelText("번개FC 점수"), "2");
    await userEvent.click(screen.getByRole("button", { name: "스코어 제안" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "두 팀의 점수를 모두 입력해 주세요.",
    );

    await userEvent.type(screen.getByLabelText("새벽FC 점수"), "100");
    await userEvent.click(screen.getByRole("button", { name: "스코어 제안" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "점수는 0부터 99까지의 정수로 입력해 주세요.",
    );
    expect(asked).toBe(false);
  });

  it("점수를 제안하면 홈 점수와 원정 점수를 보내고 확인 대기로 바뀐다", async () => {
    ended();
    let detail = makeGameDetail({ viewer: viewer({ canPropose: true }) });
    let body: unknown = null;
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/result", async ({ request }) => {
        body = await request.json();
        detail = makeGameDetail({
          resultStatus: "PROPOSED",
          homeScore: 2,
          awayScore: 1,
          resultProposedBy: 20,
          resultProposedAt: "2026-12-10T05:00:00Z",
        });
        return HttpResponse.json(detail);
      }),
    );
    renderRoute("/games/700");

    await userEvent.type(await screen.findByLabelText("번개FC 점수"), "2");
    await userEvent.type(screen.getByLabelText("새벽FC 점수"), "1");
    await userEvent.click(screen.getByRole("button", { name: "스코어 제안" }));

    expect(
      await screen.findByText(/상대 팀 확인을 기다려요/),
    ).toBeInTheDocument();
    expect(body).toEqual({ homeScore: 2, awayScore: 1 });
    expect(screen.getByText("1 : 2")).toBeInTheDocument();
    expect(screen.getByText(/72시간/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "스코어 제안" }),
    ).not.toBeInTheDocument();
  });

  it("제안이 거절되면 서버 문구를 보이고 입력은 남긴다", async () => {
    ended();
    loginWith(makeGameDetail({ viewer: viewer({ canPropose: true }) }));
    server.use(
      http.post("*/api/v1/games/700/result", () =>
        HttpResponse.json(
          {
            code: "RESULT_NOT_PROPOSABLE",
            message: "지금은 스코어를 입력할 수 없습니다.",
          },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/games/700");

    await userEvent.type(await screen.findByLabelText("번개FC 점수"), "2");
    await userEvent.type(screen.getByLabelText("새벽FC 점수"), "1");
    await userEvent.click(screen.getByRole("button", { name: "스코어 제안" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "지금은 스코어를 입력할 수 없습니다.",
    );
    expect(screen.getByLabelText("번개FC 점수")).toHaveValue(2);
  });

  const proposed = (overrides: Partial<GameDetail> = {}) =>
    makeGameDetail({
      resultStatus: "PROPOSED",
      homeScore: 2,
      awayScore: 1,
      resultProposedBy: 10,
      resultProposedAt: "2026-12-10T04:00:00Z",
      viewer: viewer({ canConfirm: true, canDispute: true }),
      ...overrides,
    });

  it("상대가 제안한 점수는 보여 주고 확인·이의 버튼이 있다", async () => {
    ended();
    loginWith(proposed());
    renderRoute("/games/700");

    expect(await screen.findByText("1 : 2")).toBeInTheDocument();
    expect(screen.getByText(/상대 팀이 제안한 스코어예요/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "스코어 확인" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "이의 제기" }),
    ).toBeInTheDocument();
  });

  it("확인하면 확인 패널을 거쳐 POST가 가고 종료된 경기로 바뀐다", async () => {
    ended();
    let detail = proposed();
    let asked = false;
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/result/confirm", () => {
        asked = true;
        detail = makeGameDetail({
          status: "FINISHED",
          resultStatus: "CONFIRMED",
          homeScore: 2,
          awayScore: 1,
        });
        return HttpResponse.json(detail);
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "스코어 확인" }),
    );
    const panel = screen.getByRole("alertdialog", {
      name: "스코어를 확인할까요?",
    });
    expect(asked).toBe(false);
    await userEvent.click(
      within(panel).getByRole("button", { name: "스코어 확인" }),
    );

    expect(await screen.findByText("확정")).toBeInTheDocument();
    expect(asked).toBe(true);
    expect(screen.getByText("1 : 2")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("이의를 제기하면 이의가 제기된 스코어로 바뀌고 다시 제안할 수 있다", async () => {
    ended();
    let detail = proposed();
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/result/dispute", () => {
        detail = makeGameDetail({
          resultStatus: "DISPUTED",
          homeScore: 2,
          awayScore: 1,
          viewer: viewer({ canPropose: true }),
        });
        return HttpResponse.json(detail);
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "이의 제기" }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "이의 제기",
      }),
    );

    expect(await screen.findByRole("heading", { name: "새 스코어를 제안해 주세요" })).toBeInTheDocument();
    expect(screen.getByText(/1 : 2에 이의가 제기됐어요/)).toBeInTheDocument();
    expect(screen.queryByText(/이의가 제기된 스코어예요/)).not.toBeInTheDocument();
    expect(screen.getByText("1 : 2")).toBeInTheDocument();
    expect(screen.getByText("확정 전")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "스코어 제안" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "스코어 확인" }),
    ).not.toBeInTheDocument();
  });

  it("확인이 거절되면 패널 안에 서버 문구를 보이고 패널을 닫지 않는다", async () => {
    ended();
    loginWith(proposed());
    server.use(
      http.post("*/api/v1/games/700/result/confirm", () =>
        HttpResponse.json(
          { code: "RESULT_NOT_PROPOSED", message: "확인할 스코어가 없습니다." },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "스코어 확인" }),
    );
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "스코어 확인",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "확인할 스코어가 없습니다.",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("내가 제안하고 기다리는 중이면 확인 버튼 없이 기다려 달라고만 알린다", async () => {
    ended();
    loginWith(proposed({ resultProposedBy: 20, viewer: viewer() }));
    renderRoute("/games/700");

    expect(
      await screen.findByText(/상대 팀 확인을 기다려요/),
    ).toBeInTheDocument();
    expect(screen.getByText(/72시간/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "스코어 확인" }),
    ).not.toBeInTheDocument();
  });
});

describe("평가", () => {
  const ended = () => vi.setSystemTime(new Date("2026-12-10T05:00:00Z"));
  const reviewer = (
    overrides: Partial<GameDetail["viewer"]> = {},
  ): GameDetail["viewer"] => ({
    teamId: 20,
    role: "LEADER",
    canCancel: false,
    canPropose: false,
    canConfirm: false,
    canDispute: false,
    canReview: true,
    myMannerScore: null,
    canReportNoShow: false,
    canDisputeNoShow: false,
    ...overrides,
  });

  it("canReview면 상대 팀 매너 점수 1~5와 평가 남기기 버튼과 기간 안내가 있고 아니면 없다", async () => {
    ended();
    loginWith(makeGameDetail({ viewer: reviewer() }));
    const { unmount } = renderRoute("/games/700");

    const group = await screen.findByRole("radiogroup", {
      name: "상대 팀 매너 점수",
    });
    expect(within(group).getAllByRole("radio")).toHaveLength(5);
    expect(
      within(group).getByRole("radio", { name: "1점" }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole("radio", { name: "5점" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "평가 남기기" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("종료 후 3일까지 남길 수 있어요."),
    ).toBeInTheDocument();
    unmount();

    loginWith(makeGameDetail());
    renderRoute("/games/700");
    await screen.findByRole("heading", { level: 1, name: "경기 상세" });
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "평가 남기기" }),
    ).not.toBeInTheDocument();
  });

  it("점수를 고르기 전에는 평가 남기기가 비활성이다", async () => {
    ended();
    loginWith(makeGameDetail({ viewer: reviewer() }));
    renderRoute("/games/700");

    expect(
      await screen.findByRole("button", { name: "평가 남기기" }),
    ).toBeDisabled();

    await userEvent.click(screen.getByRole("radio", { name: "3점" }));
    expect(screen.getByRole("button", { name: "평가 남기기" })).toBeEnabled();
  });

  it("점수를 고르고 누르면 확인 패널이 뜨고 확인하면 점수가 담긴 POST가 가고 남긴 점수로 바뀐다", async () => {
    ended();
    let detail = makeGameDetail({ viewer: reviewer() });
    let body: unknown = null;
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/review", async ({ request }) => {
        body = await request.json();
        detail = makeGameDetail({
          viewer: reviewer({ canReview: false, myMannerScore: 4 }),
        });
        return HttpResponse.json(detail);
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(await screen.findByRole("radio", { name: "4점" }));
    await userEvent.click(screen.getByRole("button", { name: "평가 남기기" }));
    const panel = screen.getByRole("alertdialog", {
      name: "평가를 남길까요?",
    });
    expect(panel).toHaveAccessibleDescription("4점을 남기면 고칠 수 없어요.");
    expect(body).toBeNull();
    await userEvent.click(
      within(panel).getByRole("button", { name: "평가 남기기" }),
    );

    expect(
      await screen.findByText("평가를 남겼어요 (4점)"),
    ).toBeInTheDocument();
    expect(body).toEqual({ mannerScore: 4 });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("서버가 거절하면 패널 안에 서버 문구를 보이고 패널을 닫지 않는다", async () => {
    ended();
    loginWith(makeGameDetail({ viewer: reviewer() }));
    server.use(
      http.post("*/api/v1/games/700/review", () =>
        HttpResponse.json(
          { code: "ALREADY_REVIEWED", message: "이미 평가를 남겼습니다." },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/games/700");

    await userEvent.click(await screen.findByRole("radio", { name: "2점" }));
    await userEvent.click(screen.getByRole("button", { name: "평가 남기기" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "평가 남기기",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "이미 평가를 남겼습니다.",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("패널에서 취소하면 아무것도 보내지 않고 닫는다", async () => {
    ended();
    let asked = false;
    loginWith(makeGameDetail({ viewer: reviewer() }));
    server.use(
      http.post("*/api/v1/games/700/review", () => {
        asked = true;
        return HttpResponse.json(makeGameDetail());
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(await screen.findByRole("radio", { name: "5점" }));
    await userEvent.click(screen.getByRole("button", { name: "평가 남기기" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "취소",
      }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(asked).toBe(false);
  });

  it("이미 남겼으면 점수만 보이고 폼이 없다", async () => {
    ended();
    loginWith(
      makeGameDetail({
        viewer: reviewer({ canReview: false, myMannerScore: 3 }),
      }),
    );
    renderRoute("/games/700");

    expect(
      await screen.findByText("평가를 남겼어요 (3점)"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "평가 남기기" }),
    ).not.toBeInTheDocument();
  });
});

describe("노쇼", () => {
  const started = () => vi.setSystemTime(new Date("2026-12-10T02:00:00Z"));
  const viewerOf = (
    overrides: Partial<GameDetail["viewer"]> = {},
  ): GameDetail["viewer"] => ({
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
    ...overrides,
  });
  // 번개FC(10)가 새벽FC(20)를 신고한 기본 신고. 마감은 신고 후 72시간.
  const report = (
    overrides: Partial<NonNullable<GameDetail["noShowReport"]>> = {},
  ): NonNullable<GameDetail["noShowReport"]> => ({
    reportedByTeamId: 10,
    reportedAt: "2026-12-10T01:30:00Z",
    disputeDeadline: "2026-12-13T01:30:00Z",
    disputedAt: null,
    ...overrides,
  });

  it("canReportNoShow면 노쇼 신고 버튼이 있고 아니면 없다", async () => {
    started();
    loginWith(makeGameDetail({ viewer: viewerOf({ canReportNoShow: true }) }));
    const { unmount } = renderRoute("/games/700");

    expect(
      await screen.findByRole("button", { name: "노쇼 신고" }),
    ).toBeInTheDocument();
    unmount();

    loginWith(makeGameDetail({ viewer: viewerOf() }));
    renderRoute("/games/700");
    await screen.findByRole("heading", { level: 1, name: "경기 상세" });
    expect(
      screen.queryByRole("button", { name: "노쇼 신고" }),
    ).not.toBeInTheDocument();
  });

  it("신고하면 확인 패널을 거쳐 POST가 가고 신고 대기 안내로 바뀐다", async () => {
    started();
    let detail = makeGameDetail({
      viewer: viewerOf({ canReportNoShow: true }),
    });
    let posted = 0;
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/no-show", () => {
        posted += 1;
        detail = makeGameDetail({
          viewer: viewerOf(),
          noShowReport: report({ reportedByTeamId: 20 }),
        });
        return HttpResponse.json(detail);
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "노쇼 신고" }),
    );
    const panel = screen.getByRole("alertdialog", {
      name: "노쇼를 신고할까요?",
    });
    expect(panel).toHaveAccessibleDescription(
      /72시간 안에 반박하지 않으면 노쇼로 확정/,
    );
    expect(panel).toHaveAccessibleDescription(/평가를 남길 수 없고/);
    expect(panel).toHaveAccessibleDescription(/스코어도 입력할 수 없어요/);
    expect(posted).toBe(0);
    await userEvent.click(
      within(panel).getByRole("button", { name: "노쇼 신고" }),
    );

    expect(await screen.findByText(/노쇼를 신고했어요/)).toBeInTheDocument();
    expect(posted).toBe(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("노쇼 신고 대기");
  });

  it("서버가 거절하면 패널 안에 서버 문구를 보이고 패널을 닫지 않는다", async () => {
    started();
    loginWith(makeGameDetail({ viewer: viewerOf({ canReportNoShow: true }) }));
    server.use(
      http.post("*/api/v1/games/700/no-show", () =>
        HttpResponse.json(
          {
            code: "NO_SHOW_ALREADY_REPORTED",
            message: "이미 노쇼가 신고된 경기입니다.",
          },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "노쇼 신고" }),
    );
    const panel = screen.getByRole("alertdialog");
    await userEvent.click(
      within(panel).getByRole("button", { name: "노쇼 신고" }),
    );

    expect(
      await within(panel).findByText("이미 노쇼가 신고된 경기입니다."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("패널에서 취소하면 아무것도 보내지 않고 닫는다", async () => {
    started();
    let posted = 0;
    loginWith(makeGameDetail({ viewer: viewerOf({ canReportNoShow: true }) }));
    server.use(
      http.post("*/api/v1/games/700/no-show", () => {
        posted += 1;
        return HttpResponse.json({});
      }),
    );
    renderRoute("/games/700");

    await userEvent.click(
      await screen.findByRole("button", { name: "노쇼 신고" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "취소" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(posted).toBe(0);
  });

  it("신고받은 팀은 반박 버튼과 마감 안내를 보고 반박하면 반박 안내로 바뀐다", async () => {
    started();
    let detail = makeGameDetail({
      viewer: viewerOf({ canDisputeNoShow: true }),
      noShowReport: report(),
    });
    let posted = 0;
    loginWith(detail);
    server.use(
      http.get("*/api/v1/games/700", () => HttpResponse.json(detail)),
      http.post("*/api/v1/games/700/no-show/dispute", () => {
        posted += 1;
        detail = makeGameDetail({
          viewer: viewerOf(),
          noShowReport: report({ disputedAt: "2026-12-10T02:00:00Z" }),
        });
        return HttpResponse.json(detail);
      }),
    );
    renderRoute("/games/700");

    expect(
      await screen.findByText(/상대 팀이 노쇼를 신고했어요/),
    ).toHaveTextContent(/12\/13/);
    expect(screen.getByRole("status")).toHaveTextContent("노쇼 신고 대기");
    expect(
      screen.queryByText(/스코어를 기다리고 있어요/),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "노쇼 반박" }));
    const panel = screen.getByRole("alertdialog", {
      name: "노쇼 신고에 반박할까요?",
    });
    expect(posted).toBe(0);
    await userEvent.click(
      within(panel).getByRole("button", { name: "반박하기" }),
    );

    expect(
      await screen.findByText(/노쇼 신고에 반박이 있었어요/),
    ).toBeInTheDocument();
    expect(posted).toBe(1);
    expect(
      screen.queryByRole("button", { name: "노쇼 반박" }),
    ).not.toBeInTheDocument();
  });

  it("신고한 팀은 반박 버튼 없이 반박을 기다린다는 안내만 본다", async () => {
    started();
    loginWith(
      makeGameDetail({
        viewer: viewerOf({ teamId: 10 }),
        noShowReport: report({ reportedByTeamId: 10 }),
      }),
    );
    renderRoute("/games/700");

    expect(
      await screen.findByText(/노쇼를 신고했어요.*반박하지 않으면/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "노쇼 반박" }),
    ).not.toBeInTheDocument();
  });

  it("노쇼로 확정된 경기는 노쇼가 된 팀을 알려 준다", async () => {
    started();
    loginWith(
      makeGameDetail({
        status: "NO_SHOW",
        viewer: viewerOf(),
        noShowReport: report({ reportedByTeamId: 10 }),
      }),
    );
    renderRoute("/games/700");

    expect(
      await screen.findByText("새벽FC의 노쇼로 확정됐어요."),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("노쇼");
  });

  it("신고가 없으면 노쇼 안내가 없다", async () => {
    started();
    loginWith(makeGameDetail({ viewer: viewerOf() }));
    renderRoute("/games/700");

    await screen.findByRole("heading", { level: 1, name: "경기 상세" });
    expect(screen.queryByText(/노쇼를 신고/)).not.toBeInTheDocument();
    expect(screen.queryByText(/노쇼 신고에/)).not.toBeInTheDocument();
  });
});
