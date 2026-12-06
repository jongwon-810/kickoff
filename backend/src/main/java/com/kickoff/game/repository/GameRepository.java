package com.kickoff.game.repository;

import com.kickoff.game.domain.Game;
import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface GameRepository extends JpaRepository<Game, Long> {

    /**
     * 팀(홈이든 원정이든)의 예정 경기 중 [start, end) 구간과 겹치는 것이 있는지. 맞닿는 구간은 겹치지 않는다.
     * 끝났거나 취소된 경기는 세지 않는다.
     */
    @Query("""
            select count(g) > 0 from Game g
            where (g.homeTeam.id = :teamId or g.awayTeam.id = :teamId)
              and g.status = com.kickoff.game.domain.GameStatus.SCHEDULED
              and g.matchAt < :end and g.endAt > :start""")
    boolean existsOverlapping(long teamId, Instant start, Instant end);

    /** 팀이 예정 경기를 가지고 있는지. 팀 삭제를 막는 조건이다. */
    @Query("""
            select count(g) > 0 from Game g
            where (g.homeTeam.id = :teamId or g.awayTeam.id = :teamId)
              and g.status = com.kickoff.game.domain.GameStatus.SCHEDULED""")
    boolean existsScheduledByTeamId(long teamId);

    /** 팀이 상태와 관계없이 경기를 한 번이라도 가졌는지. 가졌다면 팀을 지우지 않고 가린다. */
    @Query("select count(g) > 0 from Game g where g.homeTeam.id = :teamId or g.awayTeam.id = :teamId")
    boolean existsByTeamId(long teamId);
}
