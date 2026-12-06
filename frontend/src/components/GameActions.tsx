import { useState, type FormEvent } from "react";
import {
  useCancelGame,
  useConfirmResult,
  useDisputeResult,
  useProposeResult,
  type GameDetail,
} from "../api/game";
import { isLateCancel, scoreError, scoreText } from "../pages/gameRules";
import { ConfirmPanel } from "./ConfirmPanel";

/**
 * 경기 상세에서 내가 할 수 있는 동작. 서버가 계산한 viewer의 can* 값을 따른다.
 * 취소, 스코어 제안, 상대가 제안한 스코어의 확인·이의.
 */
export function GameActions({ game }: { game: GameDetail }) {
  const { viewer } = game;
  if (
    !viewer.canCancel &&
    !viewer.canPropose &&
    !viewer.canConfirm &&
    !viewer.canDispute
  ) {
    return null;
  }
  return (
    <div className="game-actions">
      {viewer.canPropose && <ProposeResult game={game} />}
      {(viewer.canConfirm || viewer.canDispute) && <ReviewResult game={game} />}
      {viewer.canCancel && <CancelGame game={game} />}
    </div>
  );
}

/** 스코어 제안. 두 팀 점수를 숫자로 받아 보내고, 서버가 거절하면 입력을 남긴 채 문구를 보인다. */
function ProposeResult({ game }: { game: GameDetail }) {
  const propose = useProposeResult(game.id);
  const [home, setHome] = useState("");
  const [away, setAway] = useState("");
  const [invalid, setInvalid] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = scoreError(home, away);
    setInvalid(problem);
    if (problem) {
      return;
    }
    propose.reset();
    propose.mutate({ homeScore: Number(home), awayScore: Number(away) });
  }

  const message = invalid ?? propose.error?.message;
  return (
    <form className="score-form" onSubmit={submit} noValidate>
      <p className="confirm-title">스코어를 입력해 주세요</p>
      <div className="score-inputs">
        <label>
          {`${game.home.name} 점수`}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            value={home}
            onChange={(e) => setHome(e.target.value)}
          />
        </label>
        <label>
          {`${game.away.name} 점수`}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={99}
            value={away}
            onChange={(e) => setAway(e.target.value)}
          />
        </label>
      </div>
      {message && (
        <p role="alert" className="alert">
          {message}
        </p>
      )}
      <button type="submit" disabled={propose.isPending}>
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
        tone="primary"
        busy={confirm.isPending}
        error={confirm.error}
        onConfirm={() =>
          confirm.mutate(undefined, { onSuccess: () => setPanel(null) })
        }
        onCancel={() => setPanel(null)}
      >
        {`${scoreText(game) ?? ""} 로 확정되고 더 이상 바꿀 수 없어요.`}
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
