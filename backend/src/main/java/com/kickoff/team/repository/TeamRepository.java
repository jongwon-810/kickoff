package com.kickoff.team.repository;

import com.kickoff.team.domain.Team;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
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
}
