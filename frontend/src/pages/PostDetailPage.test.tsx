import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MapStadium } from "../components/StadiumMap";
import type { MyTeam } from "../api/team";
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
  it("경기 정보와 주최 팀의 평판을 보여 준다", async () => {
    postApi(makePost({ note: "아침 같이 먹어요", canManage: false }));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { level: 1, name: "모집글" }),
    ).toBeInTheDocument();
    expect(screen.getByText("12월 6일 일요일")).toBeInTheDocument();
    expect(screen.getByText("06:00 – 08:00")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "경기 정보" })).toHaveTextContent("구장손기정체육공원");
    expect(screen.getByText("서울특별시 중구 청파로 456")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "경기 정보" })).toHaveTextContent(
      "방식11 vs 11 · 중급2시간비용반반한마디아침 같이 먹어요",
    );

    expect(screen.getByText("번개FC")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "팀 보기" })).toBeInTheDocument();
    expect(screen.getByText("중급 · 서울 마포구")).toBeInTheDocument();
    const host = screen.getByRole("region", { name: "주최 팀" });
    expect(host).toHaveTextContent("매너4.6");
    expect(host).toHaveTextContent("평가5건");
    expect(host).toHaveTextContent("노쇼1");
    expect(host).toHaveTextContent("당일 취소2");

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

  it("신청 버튼을 고정하려고 하단 메뉴를 숨긴다", async () => {
    postApi(makePost({ canManage: false }));

    renderRoute("/posts/1");
    await screen.findByRole("heading", { level: 1, name: "모집글" });

    expect(
      screen.queryByRole("navigation", { name: "주 메뉴" }),
    ).not.toBeInTheDocument();
  });

  it("경기가 가까우면 날짜 옆에 상대일을 붙인다", async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    postApi(makePost({ matchAt: tomorrow, canManage: false }));

    renderRoute("/posts/1");

    expect(await screen.findByText("내일")).toBeInTheDocument();
  });

  it("팀 보기를 누르면 화면을 옮기지 않고 팀 정보 팝업이 뜨며, 닫으면 글 상세로 돌아온다", async () => {
    server.use(
      http.get("*/api/v1/teams/10/reputation", () =>
        HttpResponse.json({
          mannerScore: 4.5,
          reviewCount: 2,
          noShowCount: 0,
          lateCancelCount: 0,
          wins: 3,
          draws: 1,
          losses: 0,
        }),
      ),
    );
    postApi(makePost({ canManage: false }));
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "팀 보기" }));

    const dialog = await screen.findByRole("dialog", { name: "번개FC" });
    expect(await within(dialog).findByText("3승 1무 0패")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("매너4.5");
    expect(dialog).toHaveTextContent("전적 4경기");
    expect(screen.getByRole("heading", { level: 1, name: "모집글" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "팀 보기" })).toHaveFocus();
  });

  it("팀 정보 팝업은 노쇼와 당일 취소 횟수를 알리고, 있으면 경고색으로 보인다", async () => {
    server.use(
      http.get("*/api/v1/teams/10/reputation", () =>
        HttpResponse.json({
          mannerScore: 3.5,
          reviewCount: 2,
          noShowCount: 1,
          lateCancelCount: 2,
          wins: 0,
          draws: 1,
          losses: 1,
        }),
      ),
    );
    postApi(makePost({ canManage: false }));
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "팀 보기" }));

    const dialog = await screen.findByRole("dialog", { name: "번개FC" });
    const noShow = (await within(dialog).findByText("노쇼")).parentElement;
    expect(noShow).toHaveTextContent("노쇼1");
    expect(noShow).toHaveAttribute("data-tone", "warn");
    expect(within(dialog).getByText("당일 취소").parentElement).toHaveTextContent("당일 취소2");
    expect(dialog).toHaveTextContent("전적 2경기");
  });

  it("경기가 없는 팀의 팝업에는 경기 수 대신 안내를 보인다", async () => {
    server.use(
      http.get("*/api/v1/teams/10/reputation", () =>
        HttpResponse.json({
          mannerScore: null,
          reviewCount: 0,
          noShowCount: 0,
          lateCancelCount: 0,
          wins: 0,
          draws: 0,
          losses: 0,
        }),
      ),
    );
    postApi(makePost({ canManage: false }));
    renderRoute("/posts/1");

    await userEvent.click(await screen.findByRole("button", { name: "팀 보기" }));

    const dialog = await screen.findByRole("dialog", { name: "번개FC" });
    expect(await within(dialog).findByText("아직 경기가 없어요")).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("0경기");
  });

  it("받은 신청 수가 있으면 맨 위 띠에 보여 주고, 없으면 그리지 않는다", async () => {
    postApi(makePost({ canManage: false, requestCount: 3 }));

    renderRoute("/posts/1");

    expect(await screen.findByText("신청 3팀")).toBeInTheDocument();
  });

  it("신청 수가 오지 않으면 신청 수를 그리지 않는다", async () => {
    postApi(makePost({ canManage: false }));

    renderRoute("/posts/1");
    await screen.findByRole("heading", { level: 1, name: "모집글" });

    expect(screen.queryByText(/^신청 \d+팀$/)).not.toBeInTheDocument();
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
    expect(screen.getByRole("region", { name: "주최 팀" })).toHaveTextContent("평가0건");
  });

  it("메모가 없으면 메모 칸을 그리지 않는다", async () => {
    postApi(makePost({ canManage: false }));

    renderRoute("/posts/1");
    await screen.findByRole("heading", { level: 1, name: "모집글" });

    expect(document.querySelector(".post-hero-note")).toBeNull();
  });

  it("관리할 수 없는 사람에게는 글 관리 메뉴와 받은 신청이 없다", async () => {
    postApi(makePost({ canManage: false }));

    renderRoute("/posts/1");
    await screen.findByRole("heading", { level: 1, name: "모집글" });

    expect(
      screen.queryByRole("button", { name: "글 관리 메뉴" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/받은 신청/)).not.toBeInTheDocument();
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
      await screen.findByRole("heading", { level: 1, name: "모집글" }),
    ).toBeInTheDocument();
  });

  it("삭제된 글은 삭제됐다고만 알려 준다", async () => {
    postApi(makePost({ status: "CANCELED", canManage: true }));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("heading", { level: 1, name: "삭제된 글이에요" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "글 관리 메뉴" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("손기정체육공원")).not.toBeInTheDocument();
  });

  it.each(["EXPIRED", "CLOSED"] as const)(
    "%s 글도 내용은 보이고 마감됐다고 알려 주며, 신청과 관리는 할 수 없다",
    async (status) => {
      postApi(makePost({ status, canManage: false }));

      renderRoute("/posts/1");

      expect(
        await screen.findByText("모집이 마감됐어요."),
      ).toBeInTheDocument();
      expect(screen.getByText("손기정체육공원")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "신청할 수 없어요" }),
      ).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "이 경기에 신청하기" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "글 관리 메뉴" }),
      ).not.toBeInTheDocument();
    },
  );
});

describe("모집글 상세 - 주최 팀 팀장·운영진", () => {
  beforeEach(() => {
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    server.use(
      http.get("*/api/v1/posts/1/requests", () => HttpResponse.json([])),
    );
  });

  async function openMenu() {
    await userEvent.click(
      await screen.findByRole("button", { name: "글 관리 메뉴" }),
    );
  }

  it("글 관리 메뉴에서 수정 화면으로 갈 수 있다", async () => {
    postApi(makePost({ canManage: true }));

    renderRoute("/posts/1");
    await openMenu();

    expect(
      screen.getByRole("menuitem", { name: "글 수정" }),
    ).toHaveAttribute("href", "/posts/1/edit");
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

    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "글 삭제" }));
    const panel = screen.getByRole("alertdialog");
    expect(panel).toHaveTextContent("모집글을 삭제할까요?");
    await userEvent.click(within(panel).getByRole("button", { name: "삭제" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(deleted).toBe(true);
  });

  it("삭제를 취소하면 그대로 남는다", async () => {
    postApi(makePost({ canManage: true }));
    renderRoute("/posts/1");

    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "글 삭제" }));
    await userEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "취소",
      }),
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "모집글" }),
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

    await openMenu();
    await userEvent.click(screen.getByRole("menuitem", { name: "글 삭제" }));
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

  it("주최 팀만 속해 있으면 자기 글에는 신청 영역이 없다", async () => {
    postApi(makePost({ canManage: true }));

    renderRoute("/posts/1");

    expect(await screen.findByText("받은 신청 0건")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "이 경기에 신청하기" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "신청" })).not.toBeInTheDocument();
  });

  it("마감된 글은 글 관리 메뉴 없이 받은 신청 요약만 보인다", async () => {
    postApi(makePost({ status: "CLOSED", canManage: true }));

    renderRoute("/posts/1");

    expect(await screen.findByText("받은 신청 0건")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "글 관리 메뉴" }),
    ).not.toBeInTheDocument();
  });

  it("주최 팀의 운영진이 다른 팀의 팀장이면 그 팀으로 신청할 수 있다", async () => {
    loginAs("1", [
      makeMyTeam({ id: 10, name: "번개FC", role: "MANAGER" }),
      makeMyTeam(),
    ]);
    postApi(makePost({ canManage: true }));

    renderRoute("/posts/1");

    expect(
      await screen.findByRole("button", { name: "이 경기에 신청하기" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "이 경기에 신청하기" }),
    );
    // 주최 팀은 신청 팀 후보가 아니라서 선택 없이 새벽FC로 고정된다.
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("새벽FC")).toBeInTheDocument();
    expect(within(sheet).queryByRole("radio")).not.toBeInTheDocument();
  });
});

describe("모집글 상세 - 받은 신청 요약", () => {
  const LIST = "*/api/v1/posts/1/requests";

  let requests: ReturnType<typeof makeRequest>[];

  beforeEach(() => {
    requests = [];
    loginAs("1", [makeMyTeam({ id: 10, name: "번개FC" })]);
    postApi(makePost({ canManage: true }));
    server.use(http.get(LIST, () => HttpResponse.json(requests)));
  });

  it("받은 신청 수와 답하지 않은 수를 한 줄로 보여 주고, 취소한 신청은 세지 않는다", async () => {
    requests = [
      makeRequest(),
      makeRequest({
        id: 501,
        status: "REJECTED",
        applicant: { ...makeRequest().applicant, id: 21, name: "야간FC" },
      }),
      makeRequest({
        id: 502,
        status: "CANCELED",
        applicant: { ...makeRequest().applicant, id: 22, name: "취소FC" },
      }),
    ];

    renderRoute("/posts/1");

    const summary = await screen.findByRole("link", { name: /받은 신청 2건/ });
    expect(summary).toHaveTextContent("답하지 않은 1건");
    expect(summary).toHaveAttribute("href", "/requests?post=1");
  });

  it("답하지 않은 신청이 없으면 그 칩은 없다", async () => {
    requests = [makeRequest({ status: "REJECTED" })];

    renderRoute("/posts/1");

    const summary = await screen.findByRole("link", { name: /받은 신청 1건/ });
    expect(summary).not.toHaveTextContent("답하지 않은");
  });

  it("받은 신청 목록은 상세에 그리지 않는다", async () => {
    requests = [makeRequest({ message: "잘 부탁드려요" })];

    renderRoute("/posts/1");
    await screen.findByRole("link", { name: /받은 신청 1건/ });

    expect(screen.queryByText("잘 부탁드려요")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "수락" }),
    ).not.toBeInTheDocument();
  });

  it("신청 목록을 불러오지 못하면 안내하고 다시 시도할 수 있다", async () => {
    server.use(http.get(LIST, () => HttpResponse.error(), { once: true }));

    renderRoute("/posts/1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "서버에 연결할 수 없습니다.",
    );

    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByText("받은 신청 0건")).toBeInTheDocument();
  });

  it("요약을 누르면 신청 탭의 그 글로 간다", async () => {
    requests = [makeRequest()];
    server.use(
      http.get("*/api/v1/teams/:id/requests/received", () =>
        HttpResponse.json({ items: [], page: 0, size: 50, totalElements: 0 }),
      ),
      http.get("*/api/v1/teams/:id/requests", () =>
        HttpResponse.json({ items: [], page: 0, size: 50, totalElements: 0 }),
      ),
    );
    const { router } = renderRoute("/posts/1");

    await userEvent.click(
      await screen.findByRole("link", { name: /받은 신청 1건/ }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe("/requests"));
    expect(router.state.location.search).toBe("?post=1");
  });
});

describe("모집글 상세 - 신청", () => {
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

  const openSheet = async () => {
    await userEvent.click(
      await screen.findByRole("button", { name: "이 경기에 신청하기" }),
    );
    return screen.getByRole("dialog");
  };

  it("로그인하지 않으면 로그인을 안내하고, 로그인한 뒤 이 글로 돌아오게 한다", async () => {
    const { router } = renderRoute("/posts/1");

    const link = await screen.findByRole("link", {
      name: "로그인하고 신청하기",
    });
    expect(link).toHaveAttribute("href", "/login");
    expect(
      screen.getByText("로그인한 팀장·운영진만 신청할 수 있어요."),
    ).toBeInTheDocument();

    await userEvent.click(link);

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"));
    expect(router.state.location.state).toEqual({ from: "/posts/1" });
  });

  it("팀이 없으면 팀을 먼저 만들라고 안내한다", async () => {
    login("2", []);

    renderRoute("/posts/1");

    expect(
      await screen.findByText("팀을 먼저 만들어야 신청할 수 있어요."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "팀 만들기" })).toHaveAttribute(
      "href",
      "/teams/new",
    );
    expect(
      screen.queryByRole("button", { name: "이 경기에 신청하기" }),
    ).not.toBeInTheDocument();
  });

  it("멤버뿐이면 팀장이나 운영진만 신청할 수 있다고 알려 준다", async () => {
    login("2", [makeMyTeam({ role: "MEMBER" })]);

    renderRoute("/posts/1");

    expect(
      await screen.findByText("팀장이나 운영진만 신청할 수 있어요."),
    ).toBeInTheDocument();
    // 팀 보기 버튼은 있지만, 신청하는 버튼은 없다.
    expect(screen.queryByRole("button", { name: /신청/ })).not.toBeInTheDocument();
  });

  it("신청할 수 있으면 수락 안내와 신청 버튼이 있고, 폼은 시트 안에 있다", async () => {
    login("2", [makeMyTeam()]);

    renderRoute("/posts/1");

    expect(
      await screen.findByText("주최 팀이 수락하면 경기가 확정돼요"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog"),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("메시지 (선택)")).not.toBeInTheDocument();

    const sheet = await openSheet();

    expect(within(sheet).getByLabelText("메시지 (선택)")).toBeInTheDocument();
    expect(within(sheet).getByText("새벽FC")).toBeInTheDocument();
    expect(within(sheet).getByLabelText("메시지 (선택)")).toHaveFocus();
  });

  it("Esc나 닫기로 시트를 닫으면 신청 버튼으로 초점이 돌아온다", async () => {
    login("2", [makeMyTeam()]);
    renderRoute("/posts/1");
    await openSheet();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "이 경기에 신청하기" }),
    ).toHaveFocus();

    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: "닫기" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("팀이 하나면 그 팀으로 메시지와 함께 신청하고, 시트가 닫히며 대기 중인 상태를 보여 준다", async () => {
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

    const sheet = await openSheet();
    await userEvent.type(
      within(sheet).getByLabelText("메시지 (선택)"),
      "  아침 운동 같이 해요  ",
    );
    await userEvent.click(within(sheet).getByRole("button", { name: "신청하기" }));

    expect(await screen.findByText("답 기다리는 중")).toBeInTheDocument();
    expect(body).toEqual({
      applicantTeamId: 20,
      message: "아침 운동 같이 해요",
    });
    expect(screen.getByText("새벽FC 이름으로 신청")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "보낸 신청" })).toHaveTextContent("새벽FC아침 운동 같이 해요");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "신청 취소" }),
    ).toBeInTheDocument();
  });

  it("메시지 없이 낸 신청은 본문에 보낸 신청 칸을 그리지 않는다", async () => {
    login("2", [makeMyTeam()]);
    mine = [makeRequest({ message: null })];
    renderRoute("/posts/1");

    expect(await screen.findByText("답 기다리는 중")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "보낸 신청" })).not.toBeInTheDocument();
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

    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: "신청하기" }));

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

    const sheet = await openSheet();
    expect(within(sheet).getByRole("radio", { name: "새벽FC" })).toHaveFocus();
    await userEvent.click(within(sheet).getByRole("button", { name: "신청하기" }));
    expect(
      within(sheet).getByText("신청할 팀을 골라 주세요."),
    ).toBeInTheDocument();
    expect(body).toBeUndefined();

    await userEvent.click(within(sheet).getByRole("radio", { name: "야간FC" }));
    expect(
      within(sheet).queryByText("신청할 팀을 골라 주세요."),
    ).not.toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "신청하기" }));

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

    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByLabelText("메시지 (선택)"));
    await userEvent.paste("가".repeat(201));
    await userEvent.click(within(sheet).getByRole("button", { name: "신청하기" }));

    expect(
      within(sheet).getByText("메시지는 200자까지 쓸 수 있어요."),
    ).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it("신청이 거부되면 시트 안에 이유를 알려 주고 다시 낼 수 있다", async () => {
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

    const sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: "신청하기" }));

    expect(await within(sheet).findByRole("alert")).toHaveTextContent(
      "모집 중인 글이 아닙니다.",
    );
    expect(within(sheet).getByRole("button", { name: "신청하기" })).toBeEnabled();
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
      await screen.findByRole("button", { name: "이 경기에 신청하기" }),
    ).toBeInTheDocument();
    expect(canceled).toBe(true);
    expect(screen.queryByText("답 기다리는 중")).not.toBeInTheDocument();
  });

  it("수락된 신청은 경기 보기로 이어 준다", async () => {
    login("2", [makeMyTeam()]);
    postApi(makePost({ status: "CLOSED", canManage: false }));
    mine = [makeRequest({ status: "ACCEPTED", gameId: 9 })];

    renderRoute("/posts/1");

    expect(await screen.findByText("수락됨")).toBeInTheDocument();
    expect(screen.getByText("경기가 확정됐어요")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "경기 보기" })).toHaveAttribute(
      "href",
      "/games/9",
    );
  });

  it("거절된 신청은 다시 낼 수 없다고 알려 주고 다른 글로 보낸다", async () => {
    login("2", [makeMyTeam()]);
    mine = [makeRequest({ status: "REJECTED" })];

    renderRoute("/posts/1");

    expect(await screen.findByText("거절됨")).toBeInTheDocument();
    expect(
      screen.getByText("이 글에는 다시 신청할 수 없어요."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "다른 모집글 보기" }),
    ).toHaveAttribute("href", "/");
    expect(
      screen.queryByRole("button", { name: "이 경기에 신청하기" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "신청 취소" }),
    ).not.toBeInTheDocument();
  });

  it("거절된 팀이 있어도 다른 팀으로는 신청할 수 있다", async () => {
    login("2", [makeMyTeam(), makeMyTeam({ id: 21, name: "야간FC" })]);
    mine = [makeRequest({ status: "REJECTED" })];

    renderRoute("/posts/1");

    const sheet = await openSheet();
    expect(within(sheet).getByText("야간FC")).toBeInTheDocument();
    expect(within(sheet).queryByText("새벽FC")).not.toBeInTheDocument();
  });

  it("마감된 글에 낸 신청이 없으면 신청할 수 없다고 알려 준다", async () => {
    login("2", [makeMyTeam()]);
    postApi(makePost({ status: "CLOSED", canManage: false }));

    renderRoute("/posts/1");

    expect(await screen.findByText("모집이 마감됐어요.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "신청할 수 없어요" }),
    ).toBeDisabled();
  });

  it("내 팀이나 내 신청을 불러오지 못하면 안내하고 다시 시도할 수 있다", async () => {
    login("2", [makeMyTeam()]);
    server.use(http.get(MINE, () => HttpResponse.error(), { once: true }));

    renderRoute("/posts/1");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "서버에 연결할 수 없습니다.",
    );

    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));

    expect(
      await screen.findByRole("button", { name: "이 경기에 신청하기" }),
    ).toBeInTheDocument();
  });
});
