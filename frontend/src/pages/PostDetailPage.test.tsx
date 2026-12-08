import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapStadium } from "../components/StadiumMap";
import type { MyTeam } from "../api/team";
import { makeGameDetail } from "../test/gameFixtures";
import { makePost, pagedPosts } from "../test/postFixtures";
import { makeMyTeam, makeRequest } from "../test/requestFixtures";
import { renderRoute } from "../test/renderRoute";
import { server } from "../test/server";
import { fakeToken } from "../test/token";

// 지도는 카카오 SDK가 필요해 가짜로 바꾼다. 받은 값만 화면에 드러낸다.
vi.mock("../components/StadiumMap", () => ({
  StadiumMap: (props: {
    stadiums: MapStadium[];
    selectedId: number | null;
  }) => (
    <div
      data-testid="map"
      data-names={props.stadiums.map((s) => s.name).join(",")}
      data-selected={props.selectedId ?? ""}
    />
  ),
}));

const POST = "*/api/v1/posts/1";
const MATCH = "2026-12-05T21:00:00Z";

const postApi = (body: object, status = 200) =>
  server.use(http.get(POST, () => HttpResponse.json(body, { status })));

/** 새로고침하면 토큰을 되찾는 것처럼 로그인된 회원으로 시작한다. */
function loginAs(userId: string, teams: MyTeam[]) {
  server.use(
    http.post("*/api/v1/auth/reissue", () =>
      HttpResponse.json({ accessToken: fakeToken(userId), expiresIn: 1800 }),
    ),
    http.get("*/api/v1/members/me/teams", () => HttpResponse.json(teams)),
    // 이 글에 낸 신청은 기본으로 없다. 필요한 테스트가 다시 정한다.
    http.get("*/api/v1/posts/1/requests/mine", () => HttpResponse.json([])),
    http.get("*/api/v1/members/me", () =>
      HttpResponse.json({
        id: Number(userId),
        email: "a@example.com",
        nickname: "에이",
        phone: null,
      }),
    ),
  );
}

beforeEach(() => {
  server.use(
    http.post(
      "*/api/v1/auth/reissue",
      () => new HttpResponse(null, { status: 401 }),
    ),
    http.get("*/api/v1/posts", () => HttpResponse.json(pagedPosts([]))),
  );
});

describe("모집글 상세", () => {
  it("팀의 믿을 만한 정도와 경기 정보를 보여 준다", async () => {
    postApi(makePost({ note: "아침 같이 먹어요", canManage: false }));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { level: 1, name: "번개FC" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "팀 보기" })).toHaveAttribute(
      "href",
      "/teams/10",
    );
    expect(screen.getByText("4.6")).toBeInTheDocument();
    expect(screen.getByText("평가 5건")).toBeInTheDocument();
    expect(screen.getByText("노쇼 1")).toBeInTheDocument();
    expect(screen.getByText("당일 취소 2")).toBeInTheDocument();
    expect(screen.getByText("서울 마포구 · 중급")).toBeInTheDocument();
    expect(screen.getByText("12/6 일 06:00 – 08:00")).toBeInTheDocument();
    expect(screen.getByText("손기정체육공원")).toBeInTheDocument();
    expect(screen.getByText("서울특별시 중구 청파로 456")).toBeInTheDocument();
    expect(screen.getByText("11:11")).toBeInTheDocument();
    expect(screen.getByText("반반")).toBeInTheDocument();
    expect(screen.getByText("아침 같이 먹어요")).toBeInTheDocument();
    expect(screen.getByTestId("map")).toHaveAttribute(
      "data-names",
      "손기정체육공원",
    );
    expect(screen.getByTestId("map")).toHaveAttribute("data-selected", "100");
    expect(screen.getByRole("link", { name: "뒤로" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("평가가 없는 팀은 점수 대신 안내를 보여 준다", async () => {
    postApi(
      makePost({
        host: { ...makePost().host, mannerScore: null, reviewCount: 0 },
        canManage: false,
      }),
    );

    renderRoute("/posts/1");

    expect(await screen.findByText("평가 없음")).toBeInTheDocument();
    expect(screen.queryByText(/평가 \d+건/)).not.toBeInTheDocument();
  });

  it("메모가 없으면 메모 칸을 그리지 않는다", async () => {
    postApi(makePost({ canManage: false }));

    renderRoute("/posts/1");
    await screen.findByRole("heading", { level: 1, name: "번개FC" });

    expect(screen.queryByText("메모")).not.toBeInTheDocument();
  });

  it("관리할 수 없는 사람에게는 수정과 삭제가 없다", async () => {
    postApi(makePost({ canManage: false }));

    renderRoute("/posts/1");
    await screen.findByRole("heading", { level: 1, name: "번개FC" });

    expect(
      screen.queryByRole("link", { name: "수정" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "삭제" }),
    ).not.toBeInTheDocument();
  });

  it("없는 글이면 찾을 수 없다고 알려 준다", async () => {
    postApi(
      { code: "POST_NOT_FOUND", message: "모집글을 찾을 수 없습니다." },
      404,
    );

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "글을 찾을 수 없어요",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "홈으로" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it.each(["abc", "0", "-3", "1.5"])(
    "주소의 번호가 %s이면 서버에 묻지 않고 찾을 수 없다고 한다",
    async (id) => {
      const asked = vi.fn();
      server.use(
        http.get(
          "*/api/v1/posts/:id",
          () => (asked(), HttpResponse.json(makePost())),
        ),
      );

      renderRoute(`/posts/${id}`);

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "글을 찾을 수 없어요",
        }),
      ).toBeInTheDocument();
      expect(asked).not.toHaveBeenCalled();
    },
  );

  it("불러오지 못하면 안내하고 다시 시도할 수 있다", async () => {
    server.use(
      http.get(POST, () => HttpResponse.error(), { once: true }),
      http.get(POST, () => HttpResponse.json(makePost({ canManage: false }))),
    );

    renderRoute("/posts/1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "서버에 연결할 수 없습니다.",
    );

    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "번개FC" }),
    ).toBeInTheDocument();
  });

  it("삭제된 글은 삭제됐다고만 알려 준다", async () => {
    postApi(makePost({ status: "CANCELED", canManage: true }));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { level: 1, name: "삭제된 글이에요" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "삭제" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("손기정체육공원")).not.toBeInTheDocument();
  });

  it("모집 기간이 지난 글도 내용은 보이고 마감됐다고 알려 준다", async () => {
    postApi(makePost({ status: "EXPIRED", canManage: false }));

    renderRoute("/posts/1");

    expect(await screen.findByText("모집이 마감됐어요.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
  });

  it("마감된 글은 내용은 보이고 마감됐다고 알려 준다", async () => {
    postApi(makePost({ status: "CLOSED", canManage: false }));

    renderRoute("/posts/1");

    expect(await screen.findByText("모집이 마감됐어요.")).toBeInTheDocument();
    expect(screen.getByText("손기정체육공원")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "수정" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "삭제" }),
    ).not.toBeInTheDocument();
  });
});

describe("모집글 상세 - 주최 팀 팀장·운영진", () => {
  beforeEach(() => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    server.use(
      http.get("*/api/v1/posts/1/requests", () => HttpResponse.json([])),
    );
  });

  it("수정 화면으로 갈 수 있다", async () => {
    postApi(makePost({ canManage: true }));

    renderRoute("/posts/1");

    expect(await screen.findByRole("link", { name: "수정" })).toHaveAttribute(
      "href",
      "/posts/1/edit",
    );
  });

  it("삭제를 확인하면 글을 지우고 홈으로 간다", async () => {
    postApi(makePost({ canManage: true }));
    let deleted = false;
    server.use(
      http.delete(
        POST,
        () => ((deleted = true), new HttpResponse(null, { status: 204 })),
      ),
    );
    const { router } = renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    const panel = screen.getByRole("alertdialog");
    expect(panel).toHaveTextContent("모집글을 삭제할까요?");
    await userEvent.click(within(panel).getByRole("button", { name: "삭제" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(deleted).toBe(true);
  });

  it("삭제를 취소하면 그대로 남는다", async () => {
    postApi(makePost({ canManage: true }));
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "취소",
      }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "번개FC" }),
    ).toBeInTheDocument();
  });

  it("삭제에 실패하면 이유를 알려 주고 화면에 남는다", async () => {
    postApi(makePost({ canManage: true }));
    server.use(
      http.delete(POST, () =>
        HttpResponse.json(
          { code: "POST_NOT_OPEN", message: "모집 중인 글만 바꿀 수 있어요." },
          { status: 409 },
        ),
      ),
    );
    const { router } = renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "삭제" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "삭제",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "모집 중인 글만 바꿀 수 있어요.",
    );
    expect(router.state.location.pathname).toBe("/posts/1");
  });
});

describe("모집글 상세 - 신청하기", () => {
  const MINE = "*/api/v1/posts/1/requests/mine";
  const APPLY = "*/api/v1/posts/1/requests";

  /** 내가 이 글에 낸 신청을 서버가 돌려주는 값. 테스트가 바꿀 수 있다. */
  let mine: ReturnType<typeof makeRequest>[];

  beforeEach(() => {
    mine = [];
    postApi(makePost({ canManage: false }));
  });

  /** 로그인한 뒤에 이 글에 낸 내 신청을 `mine`으로 돌려주게 한다(loginAs가 정한 기본값을 덮는다). */
  function login(userId: string, teams: MyTeam[]) {
    loginAs(userId, teams);
    server.use(http.get(MINE, () => HttpResponse.json(mine)));
  }

  it("로그인하지 않으면 로그인을 안내하고, 로그인한 뒤 이 글로 돌아오게 한다", async () => {
    renderRoute("/posts/1");

    const login = await screen.findByRole("link", { name: "로그인" });
    expect(login).toHaveAttribute("href", "/login");
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
  });

  it("팀이 없으면 팀을 먼저 만들라고 안내한다", async () => {
    login("2", []);

    renderRoute("/posts/1");

    expect(
      await screen.findByText("팀을 먼저 만들어 주세요."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "팀 만들기" })).toHaveAttribute(
      "href",
      "/teams/new",
    );
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
  });

  it("멤버뿐이면 팀장이나 운영진만 신청할 수 있다고 알려 준다", async () => {
    login("2", [makeMyTeam({ role: "MEMBER" })]);

    renderRoute("/posts/1");

    expect(
      await screen.findByText("팀장이나 운영진만 신청할 수 있어요."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
  });

  it("팀이 하나면 그 팀으로 메시지와 함께 신청하고, 신청 중인 상태를 보여 준다", async () => {
    login("2", [makeMyTeam()]);
    let body: unknown;
    server.use(
      http.post(APPLY, async ({ request }) => {
        body = await request.json();
        mine = [makeRequest({ message: "아침 운동 같이 해요" })];
        return HttpResponse.json(mine[0], { status: 201 });
      }),
    );
    renderRoute("/posts/1");

    expect(await screen.findByText("새벽FC")).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText("메시지 (선택)"),
      "  아침 운동 같이 해요  ",
    );
    await userEvent.click(screen.getByRole("button", { name: "신청하기" }));

    expect(await screen.findByText("대기 중")).toBeInTheDocument();
    expect(body).toEqual({
      applicantTeamId: 20,
      message: "아침 운동 같이 해요",
    });
    expect(screen.getByText("아침 운동 같이 해요")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "신청 취소" }),
    ).toBeInTheDocument();
  });

  it("메시지를 비우면 메시지 없이 신청한다", async () => {
    login("2", [makeMyTeam()]);
    let body: unknown;
    server.use(
      http.post(APPLY, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(makeRequest(), { status: 201 });
      }),
    );
    renderRoute("/posts/1");

    await userEvent.click(
      await screen.findByRole("button", { name: "신청하기" }),
    );

    await waitFor(() =>
      expect(body).toEqual({ applicantTeamId: 20, message: null }),
    );
  });

  it("팀이 둘 이상이면 팀을 골라야 신청할 수 있다", async () => {
    login("2", [
      makeMyTeam(),
      makeMyTeam({ id: 21, name: "야간FC", role: "MANAGER" }),
    ]);
    let body: unknown;
    server.use(
      http.post(APPLY, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(makeRequest(), { status: 201 });
      }),
    );
    renderRoute("/posts/1");

    await userEvent.click(
      await screen.findByRole("button", { name: "신청하기" }),
    );
    expect(screen.getByText("신청할 팀을 골라 주세요.")).toBeInTheDocument();
    expect(body).toBeUndefined();

    await userEvent.selectOptions(screen.getByLabelText("신청 팀"), "야간FC");
    expect(
      screen.queryByText("신청할 팀을 골라 주세요."),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "신청하기" }));

    await waitFor(() =>
      expect(body).toEqual({ applicantTeamId: 21, message: null }),
    );
  });

  it("메시지가 200자를 넘으면 보내지 않고 알려 준다", async () => {
    login("2", [makeMyTeam()]);
    const asked = vi.fn();
    server.use(
      http.post(
        APPLY,
        () => (asked(), HttpResponse.json(makeRequest(), { status: 201 })),
      ),
    );
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByLabelText("메시지 (선택)"));
    await userEvent.paste("가".repeat(201));
    await userEvent.click(screen.getByRole("button", { name: "신청하기" }));

    expect(
      screen.getByText("메시지는 200자까지 쓸 수 있어요."),
    ).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it("신청이 거부되면 이유를 알려 주고 다시 낼 수 있다", async () => {
    login("2", [makeMyTeam()]);
    server.use(
      http.post(APPLY, () =>
        HttpResponse.json(
          { code: "POST_NOT_OPEN", message: "모집 중인 글이 아닙니다." },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/posts/1");

    await userEvent.click(
      await screen.findByRole("button", { name: "신청하기" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "모집 중인 글이 아닙니다.",
    );
    expect(screen.getByRole("button", { name: "신청하기" })).toBeEnabled();
  });

  it("대기 중인 신청은 확인한 뒤 취소하고, 취소하면 다시 신청할 수 있다", async () => {
    login("2", [makeMyTeam()]);
    mine = [makeRequest()];
    let canceled = false;
    server.use(
      http.delete("*/api/v1/requests/500", () => {
        canceled = true;
        mine = [makeRequest({ status: "CANCELED" })];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderRoute("/posts/1");

    await userEvent.click(
      await screen.findByRole("button", { name: "신청 취소" }),
    );
    const panel = screen.getByRole("alertdialog", {
      name: "번개FC에 보낸 신청을 취소할까요?",
    });
    await userEvent.click(
      within(panel).getByRole("button", { name: "신청 취소" }),
    );

    expect(
      await screen.findByRole("button", { name: "신청하기" }),
    ).toBeInTheDocument();
    expect(canceled).toBe(true);
    expect(screen.queryByText("대기 중")).not.toBeInTheDocument();
  });

  it("거절된 신청은 상태만 보여 주고 다시 낼 수 없다고 알려 준다", async () => {
    login("2", [makeMyTeam()]);
    mine = [makeRequest({ status: "REJECTED" })];

    renderRoute("/posts/1");

    expect(await screen.findByText("거절됨")).toBeInTheDocument();
    expect(
      screen.getByText("이 글에는 다시 신청할 수 없어요."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청 취소" }),
    ).not.toBeInTheDocument();
  });

  it("수락된 신청은 마감된 글에서도 경기가 확정됐다고 알려 준다", async () => {
    login("2", [makeMyTeam()]);
    postApi(makePost({ status: "CLOSED", canManage: false }));
    mine = [makeRequest({ status: "ACCEPTED" })];

    renderRoute("/posts/1");

    expect(await screen.findByText("수락됨")).toBeInTheDocument();
    expect(screen.getByText(/수락된 신청이에요/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "경기 보기" })).toHaveAttribute(
      "href",
      "/games",
    );
    expect(screen.getByText("모집이 마감됐어요.")).toBeInTheDocument();
  });

  it("마감된 글에 낸 신청이 없으면 신청 영역을 그리지 않는다", async () => {
    login("2", [makeMyTeam()]);
    postApi(makePost({ status: "CLOSED", canManage: false }));

    renderRoute("/posts/1");

    expect(await screen.findByText("모집이 마감됐어요.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText("불러오는 중…")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("heading", { name: "신청" }),
    ).not.toBeInTheDocument();
  });

  it("주최 팀만 속해 있으면 자기 글에는 신청 칸이 없다", async () => {
    login("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    server.use(http.get(APPLY, () => HttpResponse.json([])));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { name: "받은 신청 0건" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청하기" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "신청" }),
    ).not.toBeInTheDocument();
  });

  it("주최 팀의 운영진이 다른 팀의 팀장이면 그 팀으로 신청할 수 있다", async () => {
    login("1", [
      makeMyTeam({ id: 10, name: "번개FC", role: "MANAGER" }),
      makeMyTeam(),
    ]);
    postApi(makePost({ canManage: true }));
    server.use(http.get(APPLY, () => HttpResponse.json([])));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("button", { name: "신청하기" }),
    ).toBeInTheDocument();
    // 주최 팀은 신청 팀 후보가 아니라서 선택 없이 새벽FC로 고정된다.
    expect(screen.queryByLabelText("신청 팀")).not.toBeInTheDocument();
  });
});

describe("모집글 상세 - 받은 신청", () => {
  const LIST = "*/api/v1/posts/1/requests";

  let requests: ReturnType<typeof makeRequest>[];

  beforeEach(() => {
    requests = [];
    server.use(http.get(LIST, () => HttpResponse.json(requests)));
  });

  it("신청한 팀의 평판과 메시지를 보여 주고, 취소한 신청은 숨긴다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    requests = [
      makeRequest({ message: "잘 부탁드려요" }),
      makeRequest({
        id: 501,
        applicant: { ...makeRequest().applicant, id: 21, name: "취소FC" },
        status: "CANCELED",
      }),
    ];

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { name: "받은 신청 1건" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "새벽FC" })).toHaveAttribute(
      "href",
      "/teams/20",
    );
    expect(screen.getByText("상급 / 서울 강남구")).toBeInTheDocument();
    expect(screen.getByText("매너").nextElementSibling).toHaveTextContent("4.2");
    expect(screen.getByText("노쇼").nextElementSibling).toHaveTextContent("0");
    expect(screen.getByText("잘 부탁드려요")).toBeInTheDocument();
    // 대기 중인 신청은 상태 이름 대신 수락·거절 버튼이 보인다.
    expect(screen.getByRole("button", { name: "수락" })).toBeInTheDocument();
    expect(screen.queryByText("취소FC")).not.toBeInTheDocument();
  });

  it("신청이 없으면 없다고 알려 준다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));

    renderRoute("/posts/1");

    expect(
      await screen.findByText("아직 신청한 팀이 없어요."),
    ).toBeInTheDocument();
  });

  it("팀장은 확인한 뒤 수락하고, 경기 화면으로 이동한다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    requests = [makeRequest()];
    let accepted = false;
    server.use(
      http.post("*/api/v1/requests/500/accept", () => {
        accepted = true;
        return HttpResponse.json({ gameId: 9, matchAt: MATCH, endAt: MATCH });
      }),
      http.get("*/api/v1/games/9", () =>
        HttpResponse.json(makeGameDetail({ id: 9 })),
      ),
    );
    const { router } = renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "수락" }));
    const panel = screen.getByRole("alertdialog", {
      name: "새벽FC의 신청을 수락할까요?",
    });
    expect(panel).toHaveAccessibleDescription(
      "경기가 확정되고 다른 신청은 거절돼요.",
    );
    await userEvent.click(within(panel).getByRole("button", { name: "수락" }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/games/9"),
    );
    expect(accepted).toBe(true);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "번개FC vs 새벽FC",
      }),
    ).toBeInTheDocument();
  });

  it("수락할 수 없으면 이유를 보여 주고 확인 패널에 남는다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    requests = [makeRequest()];
    server.use(
      http.post("*/api/v1/requests/500/accept", () =>
        HttpResponse.json(
          {
            code: "HOST_TIME_CONFLICT",
            message: "우리 팀에 같은 시간대의 확정 경기가 있습니다.",
          },
          { status: 409 },
        ),
      ),
    );
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "수락" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "수락",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "우리 팀에 같은 시간대의 확정 경기가 있습니다.",
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("수락을 취소하면 아무것도 보내지 않는다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    requests = [makeRequest()];
    const asked = vi.fn();
    server.use(
      http.post(
        "*/api/v1/requests/500/accept",
        () => (asked(), HttpResponse.json({})),
      ),
    );
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "수락" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "취소",
      }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "수락" })).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it("팀장은 확인한 뒤 거절한다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    requests = [makeRequest()];
    server.use(
      http.post("*/api/v1/requests/500/reject", () => {
        requests = [makeRequest({ status: "REJECTED" })];
        return HttpResponse.json(requests[0]);
      }),
    );
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "거절" }));
    const panel = screen.getByRole("alertdialog", {
      name: "새벽FC의 신청을 거절할까요?",
    });
    await userEvent.click(within(panel).getByRole("button", { name: "거절" }));

    expect(await screen.findByText("거절됨")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "수락" }),
    ).not.toBeInTheDocument();
  });

  it("운영진은 신청을 보기만 하고 수락·거절은 팀장만 할 수 있다고 알려 준다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC", role: "MANAGER" })]);
    postApi(makePost({ canManage: true }));
    requests = [makeRequest()];

    renderRoute("/posts/1");

    expect(await screen.findByText("새벽FC")).toBeInTheDocument();
    expect(
      screen.getByText("수락과 거절은 팀장만 할 수 있어요."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "수락" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "거절" }),
    ).not.toBeInTheDocument();
  });

  it("마감된 글의 받은 신청은 결과만 보여 준다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ status: "CLOSED", canManage: true }));
    requests = [
      makeRequest({ status: "ACCEPTED" }),
      makeRequest({
        id: 501,
        status: "REJECTED",
        applicant: { ...makeRequest().applicant, id: 21, name: "야간FC" },
      }),
    ];

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { name: "받은 신청 2건" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/수락된 신청이에요/)).toBeInTheDocument();
    expect(screen.getByText("거절됨")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "수락" }),
    ).not.toBeInTheDocument();
  });

  it("신청 목록을 불러오지 못하면 안내하고 다시 시도할 수 있다", async () => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    server.use(http.get(LIST, () => HttpResponse.error(), { once: true }));

    renderRoute("/posts/1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "서버에 연결할 수 없습니다.",
    );

    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(
      await screen.findByText("아직 신청한 팀이 없어요."),
    ).toBeInTheDocument();
  });
});
