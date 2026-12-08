import { useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "../api/error";
import { useGame, type GameDetail } from "../api/game";
import { BackHeader } from "../components/BackHeader";
import { GameActions } from "../components/GameActions";
import { GameScoreboard } from "../components/GameScoreboard";
import { LoadError } from "../components/LoadError";
import { PageHeader } from "../components/PageHeader";
import { StadiumMap } from "../components/StadiumMap";
import {
  AUTO_CONFIRM_HOURS,
  durationMin,
  isAwaitingResult,
  isNoShowPending,
  sides,
} from "./gameRules";
import {
  formatMannerScore,
  formatMatchRange,
  formatMatchTime,
} from "./postRules";
import { TeamPopupButton } from "../components/TeamPopupButton";
import { SKILL_LABELS } from "./teamRules";

export function GameDetailPage() {
  const { gameId } = useParams();
  const id = Number(gameId);
  // 숫자가 아닌 주소는 서버에 묻지 않고 없는 경기로 본다.
  if (!Number.isSafeInteger(id) || id <= 0) {
    return (
      <GameGone title="경기를 찾을 수 없어요">
        주소가 바뀌었거나 잘못 입력됐습니다.
      </GameGone>
    );
  }
  return <GameDetailView key={id} id={id} />;
}

function GameDetailView({ id }: { id: number }) {
  const query = useGame(id);

  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return (
        <GameGone title="경기를 찾을 수 없어요">
          주소가 바뀌었거나 경기가 없어졌어요.
        </GameGone>
      );
    }
    if (query.error instanceof ApiError && query.error.status === 403) {
      return (
        <GameGone title="볼 수 없는 경기예요">
          경기에 참가하는 두 팀의 팀원만 볼 수 있어요.
        </GameGone>
      );
    }
    return (
      <>
        <BackHeader to="/games" label="뒤로" />
        <div className="page-body">
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        </div>
      </>
    );
  }
  if (!query.data) {
    return <p className="page-body">불러오는 중…</p>;
  }
  return <GameBody game={query.data} />;
}

function GameBody({ game }: { game: GameDetail }) {
  // 화면을 연 시각을 기준으로 결과 대기를 판단한다. 렌더마다 바뀌지 않게 처음 한 번만 얻는다.
  const [now] = useState(() => new Date());
  const { stadium } = game;
  const noShowPending = isNoShowPending(game);
  const { mine, opponent } = sides(game, game.viewer.teamId);
  const canceledBy =
    game.canceledByTeamId === game.home.id
      ? game.home
      : game.canceledByTeamId === game.away.id
        ? game.away
        : null;

  return (
    <>
      <header className="game-bar">
        <Link to="/games" className="close-link" aria-label="뒤로">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </Link>
        <h1>경기 상세</h1>
      </header>
      <div className="page-body game-detail">
        <GameScoreboard game={game} now={now} />

        <div className="game-notes">
          {game.status === "CANCELED" && canceledBy && game.canceledAt && (
            <p>{`취소한 팀: ${canceledBy.name} · ${formatMatchTime(game.canceledAt)}`}</p>
          )}
          {game.status === "FINISHED" && <p>경기가 끝났어요.</p>}
          {game.status === "SCHEDULED" &&
            !noShowPending &&
            isAwaitingResult(game, now) &&
            game.resultStatus === "NONE" && <p>스코어를 입력해 주세요.</p>}
          <NoShowNote game={game} />
          {game.status === "SCHEDULED" && <ResultNote game={game} />}
          {game.viewer.myMannerScore !== null && (
            <p>{`평가를 남겼어요 (${game.viewer.myMannerScore}점)`}</p>
          )}
        </div>

        <GameActions game={game} />

        <section className="game-section" aria-labelledby="game-info-title">
          <h2 id="game-info-title">경기 정보</h2>
          <div className="game-box">
            <dl className="info-list">
              <dt>일시</dt>
              <dd>{formatMatchRange(game.matchAt, durationMin(game))}</dd>
              <dt>구장</dt>
              <dd>
                <span className="info-strong">{stadium.name}</span>
                <span className="info-sub">{stadium.address}</span>
              </dd>
            </dl>
            <StadiumMap
              origin={null}
              stadiums={[stadium]}
              selectedId={stadium.id}
              onSelect={() => {}}
            />
          </div>
        </section>

        <section className="game-section" aria-labelledby="game-teams-title">
          <h2 id="game-teams-title">두 팀</h2>
          {[mine, opponent].map((team) => (
            <div key={team.id} className="game-box game-team">
              <div className="game-team-head">
                <TeamPopupButton team={team}>{team.name}</TeamPopupButton>
                {team.id === mine.id && <span className="board-tag mine">우리 팀</span>}
              </div>
              <p className="team-meta">
                {team.region} · {SKILL_LABELS[team.skillLevel]}
              </p>
              <div className="team-stats">
                <div className="team-stat">
                  <span className="stat-label">
                    {team.reviewCount > 0 ? `매너 · ${team.reviewCount}건` : "매너"}
                  </span>
                  <strong className="stat-value">
                    {formatMannerScore(team.mannerScore)}
                  </strong>
                </div>
                <div className="team-stat">
                  <span className="stat-label">노쇼</span>
                  <strong className="stat-value">{team.noShowCount}</strong>
                </div>
                <div className="team-stat">
                  <span className="stat-label">당일 취소</span>
                  <strong className="stat-value">{team.lateCancelCount}</strong>
                </div>
              </div>
            </div>
          ))}
        </section>

        {game.opponentContact && (
          <section
            className="game-section"
            aria-labelledby="game-contact-title"
          >
            <h2 id="game-contact-title">상대 연락처</h2>
            <div className="game-box">
              <p className="info-strong">{game.opponentContact.nickname}</p>
              <a
                href={`tel:${game.opponentContact.phone}`}
                className="call-link"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
                </svg>
                {game.opponentContact.phone}
              </a>
              <p className="hint">경기가 끝나고 7일 뒤까지 볼 수 있어요.</p>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

/**
 * 노쇼 신고의 진행 안내. 대기 중이면 신고한 팀과 신고받은 팀에 서로 다른 문구를, 반박됐으면 그 사실을,
 * 노쇼로 확정됐으면 노쇼가 된 팀(신고한 팀의 상대)을 알린다.
 */
function NoShowNote({ game }: { game: GameDetail }) {
  const report = game.noShowReport;
  if (!report) {
    return null;
  }
  if (game.status === "NO_SHOW") {
    const noShowTeam =
      report.reportedByTeamId === game.home.id ? game.away : game.home;
    return <p>{`${noShowTeam.name}의 노쇼로 확정됐어요.`}</p>;
  }
  if (report.disputedAt !== null) {
    return (
      <p>노쇼 신고에 반박이 있었어요. 경기는 그대로 진행되고 노쇼로 집계되지 않아요.</p>
    );
  }
  if (game.status !== "SCHEDULED") {
    return null;
  }
  const deadline = formatMatchTime(report.disputeDeadline);
  return report.reportedByTeamId === game.viewer.teamId ? (
    <p>{`노쇼를 신고했어요. 상대 팀이 ${deadline}까지 반박하지 않으면 노쇼로 확정돼요.`}</p>
  ) : (
    <p>{`상대 팀이 노쇼를 신고했어요. ${deadline}까지 반박하지 않으면 노쇼로 확정되고, 반박해야 스코어와 평가를 남길 수 있어요.`}</p>
  );
}

/** 제안된 스코어와 이의 중인 스코어의 안내. 스코어 자체는 맨 위 카드에 보인다. */
function ResultNote({ game }: { game: GameDetail }) {
  if (game.resultStatus !== "PROPOSED" && game.resultStatus !== "DISPUTED") {
    return null;
  }
  const mine = game.resultProposedBy === game.viewer.teamId;
  return game.resultStatus === "DISPUTED" ? (
    <p>이의가 제기된 스코어예요. 두 팀 모두 새 스코어를 제안할 수 있어요.</p>
  ) : mine ? (
    <p>{`상대 팀 확인을 기다려요. ${AUTO_CONFIRM_HOURS}시간 안에 응답이 없으면 자동으로 확정돼요.`}</p>
  ) : (
    <p>
      상대 팀이 제안한 스코어예요. 맞으면 확인하고, 다르면 이의를 제기해 주세요.
    </p>
  );
}

function GameGone({ title, children }: { title: string; children: string }) {
  return (
    <>
      <BackHeader to="/games" label="뒤로" />
      <PageHeader title={title} />
      <div className="page-body">
        <p>{children}</p>
        <Link to="/games">경기 목록으로</Link>
      </div>
    </>
  );
}
