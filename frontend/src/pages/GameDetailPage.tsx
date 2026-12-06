import { useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "../api/error";
import { useGame, type GameDetail } from "../api/game";
import { BackHeader } from "../components/BackHeader";
import { GameActions } from "../components/GameActions";
import { LoadError } from "../components/LoadError";
import { PageHeader } from "../components/PageHeader";
import { StadiumMap } from "../components/StadiumMap";
import {
  AUTO_CONFIRM_HOURS,
  durationMin,
  isAwaitingResult,
  scoreText,
  statusText,
} from "./gameRules";
import {
  formatMannerScore,
  formatMatchRange,
  formatMatchTime,
} from "./postRules";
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
  const { home, away, stadium } = game;
  const score = scoreText(game);
  const canceledBy =
    game.canceledByTeamId === home.id
      ? home
      : game.canceledByTeamId === away.id
        ? away
        : null;

  return (
    <>
      <BackHeader to="/games" label="뒤로" />
      <PageHeader title={`${home.name} vs ${away.name}`} />
      <div className="page-body game-detail">
        <p
          role="status"
          className={`request-status status-${game.status.toLowerCase()}`}
        >
          {statusText(game, now)}
        </p>
        {game.status === "CANCELED" && canceledBy && game.canceledAt && (
          <p>{`취소한 팀: ${canceledBy.name} · ${formatMatchTime(game.canceledAt)}`}</p>
        )}
        {game.status === "FINISHED" && (
          <>
            <p>경기가 끝났어요.</p>
            {score && <p className="game-score">{score}</p>}
          </>
        )}
        {game.status === "SCHEDULED" &&
          isAwaitingResult(game, now) &&
          game.resultStatus === "NONE" && <p>스코어를 입력해 주세요.</p>}
        {game.status === "SCHEDULED" && (
          <ResultNote game={game} score={score} />
        )}

        {game.viewer.myMannerScore !== null && (
          <p>{`평가를 남겼어요 (${game.viewer.myMannerScore}점)`}</p>
        )}

        <GameActions game={game} />

        <section className="team-section" aria-labelledby="game-info-title">
          <h2 id="game-info-title">경기 정보</h2>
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
        </section>

        <section className="team-section" aria-labelledby="game-teams-title">
          <h2 id="game-teams-title">두 팀</h2>
          {[home, away].map((team) => (
            <div key={team.id} className="game-team">
              <Link to={`/teams/${team.id}`} className="team-link">
                {team.name}
              </Link>
              <p className="team-meta">
                {team.region} · {SKILL_LABELS[team.skillLevel]}
              </p>
              <div className="trust-row">
                <span className="trust-manner">
                  {formatMannerScore(team.mannerScore)}
                </span>
                {team.reviewCount > 0 && <span>평가 {team.reviewCount}건</span>}
                <span>노쇼 {team.noShowCount}</span>
                <span>당일 취소 {team.lateCancelCount}</span>
              </div>
            </div>
          ))}
        </section>

        {game.opponentContact && (
          <section
            className="team-section"
            aria-labelledby="game-contact-title"
          >
            <h2 id="game-contact-title">상대 연락처</h2>
            <p>{game.opponentContact.nickname}</p>
            <a href={`tel:${game.opponentContact.phone}`} className="team-link">
              {game.opponentContact.phone}
            </a>
            <p className="hint">경기가 끝나고 7일 뒤까지 볼 수 있어요.</p>
          </section>
        )}
      </div>
    </>
  );
}

/** 제안된 스코어와 이의 중인 스코어의 안내. 확정된 스코어는 종료 문구에서 보인다. */
function ResultNote({
  game,
  score,
}: {
  game: GameDetail;
  score: string | null;
}) {
  if (game.resultStatus !== "PROPOSED" && game.resultStatus !== "DISPUTED") {
    return null;
  }
  const mine = game.resultProposedBy === game.viewer.teamId;
  return (
    <>
      {score && <p className="game-score">{score}</p>}
      {game.resultStatus === "DISPUTED" ? (
        <p>
          이의가 제기된 스코어예요. 두 팀 모두 새 스코어를 제안할 수 있어요.
        </p>
      ) : mine ? (
        <p>{`상대 팀 확인을 기다려요. ${AUTO_CONFIRM_HOURS}시간 안에 응답이 없으면 자동으로 확정돼요.`}</p>
      ) : (
        <p>
          상대 팀이 제안한 스코어예요. 맞으면 확인하고, 다르면 이의를 제기해
          주세요.
        </p>
      )}
    </>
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
