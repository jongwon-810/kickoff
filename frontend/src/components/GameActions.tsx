import { useState, type FormEvent } from "react";
import {
  useCancelGame,
  useConfirmResult,
  useDisputeNoShow,
  useDisputeResult,
  useProposeResult,
  useReportNoShow,
  useReviewGame,
  type GameDetail,
} from "../api/game";
import {
  isLateCancel,
  MANNER_SCORES,
  NO_SHOW_DISPUTE_HOURS,
  myScoreText,
  REVIEW_DAYS,
  scoreError,
  sides,
} from "../pages/gameRules";
import { ConfirmPanel } from "./ConfirmPanel";

/**
 * 경기 상세에서 내가 할 수 있는 동작. 서버가 계산한 viewer의 can* 값을 따른다.
 * 취소, 스코어 제안, 상대가 제안한 스코어의 확인·이의, 상대 팀 평가, 노쇼 신고·반박.
 */
export function GameActions({ game }: { game: GameDetail }) {
  const { viewer } = game;
  if (
    !viewer.canCancel &&
    !viewer.canPropose &&
    !viewer.canConfirm &&
    !viewer.canDispute &&
    !viewer.canReview &&
    !viewer.canReportNoShow &&
    !viewer.canDisputeNoShow
  ) {
    return null;
  }
  return (
    <div className="game-actions">
      {viewer.canPropose && <ProposeResult game={game} />}
      {(viewer.canConfirm || viewer.canDispute) && <ReviewResult game={game} />}
      {viewer.canReview && <WriteReview game={game} />}
      {viewer.canDisputeNoShow && <DisputeNoShow game={game} />}
      {viewer.canReportNoShow && <ReportNoShow game={game} />}
      {viewer.canCancel && <CancelGame game={game} />}
    </div>
  );
}

/**
 * 스코어 제안. 두 팀 점수를 숫자로 받아 보내고, 서버가 거절하면 입력을 남긴 채 문구를 보인다.
 * 우리 팀 입력칸이 먼저 오고, 보낼 때 홈·원정 점수로 바꾼다.
 */
function ProposeResult({ game }: { game: GameDetail }) {
  const propose = useProposeResult(game.id);
  const { mine, opponent, mineIsHome } = sides(game, game.viewer.teamId);
  const disputed = game.resultStatus === "DISPUTED";
  const [mineScore, setMineScore] = useState("");
  const [opponentScore, setOpponentScore] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = scoreError(mineScore, opponentScore);
    setInvalid(problem);
    if (problem) {
      return;
    }
    propose.reset();
    propose.mutate(
      mineIsHome
        ? { homeScore: Number(mineScore), awayScore: Number(opponentScore) }
        : { homeScore: Number(opponentScore), awayScore: Number(mineScore) },
    );
  }

  const message = invalid ?? propose.error?.message;
  return (
    <form className="score-form" onSubmit={submit} noValidate>
      <h2>{disputed ? "새 스코어를 제안해 주세요" : "스코어를 입력해 주세요"}</h2>
      <p className="game-lead">
        {disputed
          ? `${myScoreText(game, game.viewer.teamId) ?? "스코어"}에 이의가 제기됐어요. 두 팀 모두 새로 제안할 수 있고, 상대가 확인하면 확정돼요.`
          : "경기가 끝났어요. 결과를 제안하면 상대 팀이 확인해요."}
      </p>
      <div className="score-inputs">
        <label>
          <span>
            {mine.name}
            <span className="sr-only"> 점수</span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            placeholder="–"
            value={mineScore}
            onChange={(e) => setMineScore(e.target.value)}
          />
        </label>
        <label>
          <span>
            {opponent.name}
            <span className="sr-only"> 점수</span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            placeholder="–"
            value={opponentScore}
            onChange={(e) => setOpponentScore(e.target.value)}
          />
        </label>
      </div>
      {message && (
        <p role="alert" className="alert">
          {message}
        </p>
      )}
      <button type="submit" className="primary" disabled={propose.isPending}>
        스코어 제안
      </button>
    </form>
  );
}

/** 상대가 제안한 스코어의 확인과 이의. 되돌릴 수 없어 확인 패널을 거친다. */
function ReviewResult({ game }: { game: GameDetail }) {
  const confirm = useConfirmResult(game.id);
  const dispute = useDisputeResult(game.id);
  const [panel, setPanel] = useState<"confirm" | "dispute" | null>(null);
  const { canConfirm, canDispute } = game.viewer;

  if (panel === "confirm") {
    return (
      <ConfirmPanel
        title="스코어를 확인할까요?"
        confirmLabel="스코어 확인"
        tone="neutral"
        busy={confirm.isPending}
        error={confirm.error}
        onConfirm={() =>
          confirm.mutate(undefined, { onSuccess: () => setPanel(null) })
        }
        onCancel={() => setPanel(null)}
      >
        {`${myScoreText(game, game.viewer.teamId) ?? ""} 로 확정되고 더 이상 바꿀 수 없어요.`}
      </ConfirmPanel>
    );
  }
  if (panel === "dispute") {
    return (
      <ConfirmPanel
        title="이의를 제기할까요?"
        confirmLabel="이의 제기"
        busy={dispute.isPending}
        error={dispute.error}
        onConfirm={() =>
          dispute.mutate(undefined, { onSuccess: () => setPanel(null) })
        }
        onCancel={() => setPanel(null)}
      >
        이의를 제기하면 스코어는 확정되지 않고, 두 팀 모두 새 스코어를 제안할 수
        있어요.
      </ConfirmPanel>
    );
  }
  return (
    <div className="confirm-actions">
      {canConfirm && (
        <button
          type="button"
          className="primary"
          onClick={() => {
            confirm.reset();
            setPanel("confirm");
          }}
        >
          스코어 확인
        </button>
      )}
      {canDispute && (
        <button
          type="button"
          className="secondary"
          onClick={() => {
            dispute.reset();
            setPanel("dispute");
          }}
        >
          이의 제기
        </button>
      )}
    </div>
  );
}

/** 경기 취소. 시작 24시간 이내면 당일 취소 횟수가 올라간다는 것을 먼저 알린다. */
function CancelGame({ game }: { game: GameDetail }) {
  const cancel = useCancelGame(game.id);
  const [confirming, setConfirming] = useState(false);
  // 패널을 연 시각을 기준으로 당일 취소인지 알린다. 렌더마다 바뀌지 않게 처음 한 번만 얻는다.
  const [now] = useState(() => new Date());

  if (!confirming) {
    return (
      <button
        type="button"
        className="secondary"
        onClick={() => {
          cancel.reset();
          setConfirming(true);
        }}
      >
        경기 취소
      </button>
    );
  }
  return (
    <ConfirmPanel
      title="경기를 취소할까요?"
      confirmLabel="경기 취소"
      busy={cancel.isPending}
      error={cancel.error}
      onConfirm={() =>
        cancel.mutate(undefined, { onSuccess: () => setConfirming(false) })
      }
      onCancel={() => setConfirming(false)}
    >
      {isLateCancel(game, now)
        ? "시작 24시간 이내에 취소하면 우리 팀의 당일 취소 횟수가 올라가요. 취소하면 되돌릴 수 없어요."
        : "취소하면 되돌릴 수 없어요."}
    </ConfirmPanel>
  );
}

/** 노쇼 신고. 신고하면 우리 팀은 이 경기의 평가를 쓸 수 없으므로 확인 패널에서 먼저 알린다. */
function ReportNoShow({ game }: { game: GameDetail }) {
  const report = useReportNoShow(game.id);
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        className="secondary"
        onClick={() => {
          report.reset();
          setConfirming(true);
        }}
      >
        노쇼 신고
      </button>
    );
  }
  return (
    <ConfirmPanel
      title="노쇼를 신고할까요?"
      confirmLabel="노쇼 신고"
      busy={report.isPending}
      error={report.error}
      onConfirm={() =>
        report.mutate(undefined, { onSuccess: () => setConfirming(false) })
      }
      onCancel={() => setConfirming(false)}
    >
      {`상대 팀이 ${NO_SHOW_DISPUTE_HOURS}시간 안에 반박하지 않으면 노쇼로 확정돼요. 신고하면 우리 팀은 이 경기의 평가를 남길 수 없고, 반박이 있기 전에는 스코어도 입력할 수 없어요.`}
    </ConfirmPanel>
  );
}

/** 노쇼 신고에 대한 반박. 반박하면 노쇼로 집계되지 않고 경기는 그대로 진행된다. */
function DisputeNoShow({ game }: { game: GameDetail }) {
  const dispute = useDisputeNoShow(game.id);
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        className="primary"
        onClick={() => {
          dispute.reset();
          setConfirming(true);
        }}
      >
        노쇼 반박
      </button>
    );
  }
  return (
    <ConfirmPanel
      title="노쇼 신고에 반박할까요?"
      confirmLabel="반박하기"
      tone="neutral"
      busy={dispute.isPending}
      error={dispute.error}
      onConfirm={() =>
        dispute.mutate(undefined, { onSuccess: () => setConfirming(false) })
      }
      onCancel={() => setConfirming(false)}
    >
      반박하면 노쇼로 집계되지 않고, 두 팀 모두 스코어를 입력할 수 있어요.
    </ConfirmPanel>
  );
}

/** 상대 팀 매너 점수(1~5) 남기기. 한 번 남기면 고칠 수 없어서 확인 패널을 거친다. */
function WriteReview({ game }: { game: GameDetail }) {
  const review = useReviewGame(game.id);
  const [score, setScore] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="review-form" aria-labelledby="review-form-title">
      <h2 id="review-form-title">상대 팀 평가</h2>
      <div
        role="radiogroup"
        aria-label="상대 팀 매너 점수"
        className="score-choices"
      >
        {MANNER_SCORES.map((value) => (
          <label
            key={value}
            className={value === score ? "score-choice chosen" : "score-choice"}
          >
            <input
              type="radio"
              name={`manner-${game.id}`}
              value={value}
              checked={value === score}
              onChange={() => setScore(value)}
            />
            <span>{`${value}점`}</span>
          </label>
        ))}
      </div>
      <p className="hint">{`종료 후 ${REVIEW_DAYS}일까지 남길 수 있어요.`}</p>
      {confirming && score !== null ? (
        <ConfirmPanel
          title="평가를 남길까요?"
          confirmLabel="평가 남기기"
          tone="neutral"
          busy={review.isPending}
          error={review.error}
          onConfirm={() =>
            review.mutate(score, { onSuccess: () => setConfirming(false) })
          }
          onCancel={() => setConfirming(false)}
        >
          {`${score}점을 남기면 고칠 수 없어요.`}
        </ConfirmPanel>
      ) : (
        <button
          type="button"
          className="primary"
          disabled={score === null}
          onClick={() => {
            review.reset();
            setConfirming(true);
          }}
        >
          평가 남기기
        </button>
      )}
    </section>
  );
}
