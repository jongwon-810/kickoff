package com.kickoff.game.dto;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.post.dto.PostResponse;
import java.time.Instant;

/**
 * 경기 목록의 한 건. 두 팀의 평판과 구장을 함께 담고 전화번호·초대 코드는 넣지 않는다.
 * 팀, 글, 구장을 미리 읽어 둔 경기만 바꿀 수 있다(트랜잭션 밖에서는 지연 로딩이 안 된다).
 */
public record GameResponse(
        Long id,
        GameStatus status,
        ResultStatus resultStatus,
        Instant matchAt,
        Instant endAt,
        PostResponse.Host home,
        PostResponse.Host away,
        PostResponse.StadiumInfo stadium,
        Integer homeScore,
        Integer awayScore) {

    public static GameResponse from(Game game) {
        return new GameResponse(game.getId(), game.getStatus(), game.getResultStatus(), game.getMatchAt(),
                game.getEndAt(), PostResponse.Host.from(game.getHomeTeam()),
                PostResponse.Host.from(game.getAwayTeam()), PostResponse.StadiumInfo.from(game.getPost().getStadium()),
                game.getHomeScore(), game.getAwayScore());
    }
}
