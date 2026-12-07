package com.kickoff.team.repository;

import com.kickoff.team.domain.Team;
import jakarta.persistence.LockModeType;
import java.util.Optional;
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
}
