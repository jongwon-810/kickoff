package com.kickoff.game.repository;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface GameRepository extends JpaRepository<Game, Long> {

    /** 글과 그 글의 경기 id. 글 하나에 경기는 많아야 하나다(game.post_id는 unique). */
    interface PostGame {
        Long getPostId();

        Long getGameId();
    }

    /** 글 id 묶음에 대한 경기 id를 한 번에 읽는다. 경기가 없는 글은 결과에 없다. */
    @Query("select g.post.id as postId, g.id as gameId from Game g where g.post.id in :postIds")
    List<PostGame> findIdsByPostIds(Collection<Long> postIds);

    /** 한 팀의 승·무·패. 결과가 없으면 모두 0이다. */
    interface TeamRecord {
        long getWins();

        long getDraws();

        long getLosses();
    }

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

    /**
     * 팀(홈이든 원정이든)의 경기를 상태별로 한 페이지 읽는다. 응답에 필요한 두 팀, 글, 구장을 함께 읽어
     * 경기 수만큼 쿼리가 늘지 않게 한다(N+1 방지). 정렬은 Pageable이 정한다.
     */
    @Query(value = """
            select g from Game g
            join fetch g.homeTeam
            join fetch g.awayTeam
            join fetch g.post p join fetch p.stadium
            where (g.homeTeam.id = :teamId or g.awayTeam.id = :teamId) and g.status in :statuses""",
            countQuery = """
            select count(g) from Game g
            where (g.homeTeam.id = :teamId or g.awayTeam.id = :teamId) and g.status in :statuses""")
    Page<Game> findPageByTeamId(long teamId, Collection<GameStatus> statuses, Pageable pageable);

    /** 상세와 응답 변환에 필요한 두 팀, 글, 구장, 제안·취소 팀을 한 번에 읽는다(트랜잭션 밖에서는 지연 로딩이 안 된다). */
    @Query("""
            select g from Game g
            join fetch g.homeTeam
            join fetch g.awayTeam
            join fetch g.post p join fetch p.stadium
            left join fetch g.resultProposedBy
            left join fetch g.canceledBy
            where g.id = :id""")
    Optional<Game> findDetailById(long id);

    /**
     * 경기 행을 잠그고 읽는다. 취소·스코어 제안·확인·이의·자동 확정이 같은 경기에서 차례로 처리되게 한다.
     * 연관은 함께 읽지 않는다(팀·글은 필요할 때 읽는다).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select g from Game g where g.id = :id")
    Optional<Game> findByIdForUpdate(long id);

    /** 제안 시각이 threshold 이전인 PROPOSED 예정 경기의 id를 오래된 순으로 읽는다. 자동 확정이 건별로 잠그고 처리한다. */
    @Query("""
            select g.id from Game g
            where g.status = com.kickoff.game.domain.GameStatus.SCHEDULED
              and g.resultStatus = com.kickoff.game.domain.ResultStatus.PROPOSED
              and g.resultProposedAt <= :threshold
            order by g.resultProposedAt, g.id""")
    List<Long> findAutoConfirmIds(Instant threshold, Pageable pageable);

    /**
     * 경기 전날 알림 후보: [from, to)에 시작하는 예정 경기 중 아직 전날 알림이 없는 것. 이미 보낸 경기를 빼야 한 번에
     * 보는 수가 차도 뒤 경기가 밀리지 않는다. 보낼지는 NotificationJobs가 잠근 뒤 정한다.
     */
    @Query("""
            select g.id from Game g
            where g.status = com.kickoff.game.domain.GameStatus.SCHEDULED
              and g.matchAt >= :from and g.matchAt < :to
              and not exists (select 1 from Notification n
                              where n.dedupeKey = concat('game:', cast(g.id as String), ':eve'))
            order by g.matchAt, g.id""")
    List<Long> findEveCandidateIds(Instant from, Instant to, Pageable pageable);

    /**
     * 평가 마감 알림 후보: [endFrom, endTo]에 끝난, 취소·노쇼가 아닌 경기(끝 경계 포함: 종료 후 정확히 2일) 중 아직
     * 할 일이 남은 팀이 있는 것. 팀마다 평가(노쇼 신고 포함)나 평가 마감 알림이 있으면 끝난 팀이다.
     */
    @Query("""
            select g.id from Game g
            where g.status <> com.kickoff.game.domain.GameStatus.CANCELED
              and g.status <> com.kickoff.game.domain.GameStatus.NO_SHOW
              and g.endAt >= :endFrom and g.endAt <= :endTo
              and not (
                (exists (select 1 from Review r where r.game = g and r.writerTeamId = g.homeTeam.id)
                 or exists (select 1 from Notification n where n.dedupeKey
                            = concat('game:', cast(g.id as String), ':review-due:', cast(g.homeTeam.id as String))))
                and
                (exists (select 1 from Review r where r.game = g and r.writerTeamId = g.awayTeam.id)
                 or exists (select 1 from Notification n where n.dedupeKey
                            = concat('game:', cast(g.id as String), ':review-due:', cast(g.awayTeam.id as String)))))
            order by g.endAt, g.id""")
    List<Long> findReviewDueCandidateIds(Instant endFrom, Instant endTo, Pageable pageable);

    /**
     * 팀의 전적을 한 쿼리로 센다. 홈이든 원정이든 확정되어 스코어가 있는 경기(FINISHED)만 세고,
     * 취소·결과 대기·제안 중·이의 중인 경기는 세지 않는다.
     */
    @Query("""
            select
              coalesce(sum(case when (g.homeTeam.id = :teamId and g.homeScore > g.awayScore)
                                  or (g.awayTeam.id = :teamId and g.awayScore > g.homeScore) then 1 else 0 end), 0L) as wins,
              coalesce(sum(case when g.homeScore = g.awayScore then 1 else 0 end), 0L) as draws,
              coalesce(sum(case when (g.homeTeam.id = :teamId and g.homeScore < g.awayScore)
                                  or (g.awayTeam.id = :teamId and g.awayScore < g.homeScore) then 1 else 0 end), 0L) as losses
            from Game g
            where g.status = com.kickoff.game.domain.GameStatus.FINISHED
              and g.homeScore is not null and g.awayScore is not null
              and (g.homeTeam.id = :teamId or g.awayTeam.id = :teamId)""")
    TeamRecord findRecordByTeamId(long teamId);

    /** 팀 하나의 승·무·패. 목록에서 팀 id 묶음을 한 번에 읽을 때 쓴다. */
    interface TeamIdRecord extends TeamRecord {
        Long getTeamId();
    }

    /** {@link #findRecordByTeamId}와 같은 기준으로 팀 id 묶음의 전적을 한 번에 센다. 경기가 없는 팀은 결과에 없다. */
    @Query("""
            select t.id as teamId,
              coalesce(sum(case when (g.homeTeam.id = t.id and g.homeScore > g.awayScore)
                                  or (g.awayTeam.id = t.id and g.awayScore > g.homeScore) then 1 else 0 end), 0L) as wins,
              coalesce(sum(case when g.homeScore = g.awayScore then 1 else 0 end), 0L) as draws,
              coalesce(sum(case when (g.homeTeam.id = t.id and g.homeScore < g.awayScore)
                                  or (g.awayTeam.id = t.id and g.awayScore < g.homeScore) then 1 else 0 end), 0L) as losses
            from Game g, Team t
            where t.id in :teamIds
              and g.status = com.kickoff.game.domain.GameStatus.FINISHED
              and g.homeScore is not null and g.awayScore is not null
              and (g.homeTeam.id = t.id or g.awayTeam.id = t.id)
            group by t.id""")
    List<TeamIdRecord> findRecordsByTeamIds(Collection<Long> teamIds);

    /** 팀이 뛴 구장과 그 지역. */
    interface PlayPlace {
        String getName();

        String getRegion();
    }

    /** 팀이 취소되지 않은 경기를 가장 많이 한 구장부터. 한 곳만 필요하면 한 건짜리 Pageable을 준다. */
    @Query("""
            select s.name as name, s.region as region
            from Game g join g.post p join p.stadium s
            where (g.homeTeam.id = :teamId or g.awayTeam.id = :teamId)
              and g.status <> com.kickoff.game.domain.GameStatus.CANCELED
            group by s.id, s.name, s.region
            order by count(g) desc, s.id""")
    List<PlayPlace> findPlayPlaces(long teamId, Pageable pageable);
}
