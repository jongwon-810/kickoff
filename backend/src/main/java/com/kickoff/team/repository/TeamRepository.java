package com.kickoff.team.repository;

import com.kickoff.team.domain.Team;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import com.kickoff.team.domain.SkillLevel;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TeamRepository extends JpaRepository<Team, Long> {

    boolean existsByInviteCode(String inviteCode);

    /** id만 읽는다. 엔티티를 미리 읽으면 잠근 뒤에도 옛 값이 남는다. */
    @Query("select t.id from Team t where t.inviteCode = :inviteCode")
    Optional<Long> findIdByInviteCode(String inviteCode);

    /** 팀 행을 잠그고 읽는다. 팀 안의 상태를 바꾸는 요청이 차례로 처리되게 한다. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Team t where t.id = :id")
    Optional<Team> findByIdForUpdate(long id);

    /**
     * 당일 취소 횟수를 DB에서 원자적으로 1 올린다(읽고 더해 쓰지 않는다). 영속성 컨텍스트를 비우지 않는다.
     * 이미 읽어 둔 팀 엔티티의 값은 옛 값으로 남으므로, 호출한 쪽은 그 값을 응답에 쓰지 않는다.
     */
    @Modifying
    @Query("update Team t set t.lateCancelCount = t.lateCancelCount + 1 where t.id = :teamId")
    int incrementLateCancelCount(long teamId);

    /**
     * 받은 평가를 합계와 건수에 DB에서 원자적으로 더한다(읽고 더해 쓰지 않는다). 영속성 컨텍스트를 비우지 않으므로
     * 이미 읽어 둔 팀 엔티티의 값은 옛 값으로 남는다.
     */
    @Modifying
    @Query("update Team t set t.mannerScoreSum = t.mannerScoreSum + :score, t.reviewCount = t.reviewCount + 1"
            + " where t.id = :teamId")
    int addReview(long teamId, int score);

    /** 노쇼 횟수를 DB에서 원자적으로 1 올린다. 영속성 컨텍스트를 비우지 않으므로 이미 읽어 둔 팀 엔티티는 옛 값이다. */
    @Modifying
    @Query("update Team t set t.noShowCount = t.noShowCount + 1 where t.id = :teamId")
    int incrementNoShowCount(long teamId);

    /**
     * 누구나 보는 팀 목록. 가려진 팀은 뺀다. q는 이름이나 지역에 들어 있는 글자, region은 지역의 앞부분,
     * formation은 11인·6인 어느 쪽이든 고른 포메이션이다. openOnly면 지금 모집 중인 글이 있는 팀만 본다.
     * 매너 평균이 높은 순이고, 평가가 없는 팀은 맨 뒤에 둔다.
     * 모집 중 조건은 exists가 아니라 in이다. exists는 팀마다 그 팀의 글을 뒤지지만, in은 모집 중인 글의 팀을 한 번만
     * 모아 두고 찾는다(팀 1만, 글 15만에서 약 1초와 0.08초. docs/pr/14-query-performance.md).
     */
    @Query(value = """
            select t from Team t
            where t.deletedAt is null
              and (:q is null or t.name like concat('%', :q, '%') or t.region like concat('%', :q, '%'))
              and (:region is null or t.region like concat(:region, '%'))
              and (:skillLevel is null or t.skillLevel = :skillLevel)
              and (:formation is null
                   or concat(',', coalesce(t.formationsEleven, ''), ',', coalesce(t.formationsSix, ''), ',')
                      like concat('%,', :formation, ',%'))
              and (:openOnly = false or t.id in (
                   select p.hostTeam.id from MatchPost p
                   where p.status = com.kickoff.post.domain.PostStatus.OPEN
                     and p.matchAt > :now))
            order by case when t.reviewCount = 0 then 1 else 0 end,
                     (case when t.reviewCount = 0 then 0.0 else (t.mannerScoreSum * 1.0 / t.reviewCount) end) desc,
                     t.id""",
            countQuery = """
            select count(t) from Team t
            where t.deletedAt is null
              and (:q is null or t.name like concat('%', :q, '%') or t.region like concat('%', :q, '%'))
              and (:region is null or t.region like concat(:region, '%'))
              and (:skillLevel is null or t.skillLevel = :skillLevel)
              and (:formation is null
                   or concat(',', coalesce(t.formationsEleven, ''), ',', coalesce(t.formationsSix, ''), ',')
                      like concat('%,', :formation, ',%'))
              and (:openOnly = false or t.id in (
                   select p.hostTeam.id from MatchPost p
                   where p.status = com.kickoff.post.domain.PostStatus.OPEN
                     and p.matchAt > :now))""")
    Page<Team> search(String q, String region, SkillLevel skillLevel, String formation, boolean openOnly, Instant now,
            Pageable pageable);
}
