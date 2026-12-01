package com.kickoff.team.repository;

import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TeamMemberRepository extends JpaRepository<TeamMember, Long> {

    boolean existsByTeamIdAndMemberId(long teamId, long memberId);

    boolean existsByMemberIdAndRole(long memberId, TeamRole role);

    // 아래 두 조회는 연관을 한 번에 읽어 팀원 수만큼 쿼리가 늘지 않게 한다.
    @Query("""
            select tm from TeamMember tm join fetch tm.member
            where tm.team.id = :teamId order by tm.joinedAt, tm.id""")
    List<TeamMember> findAllByTeamIdWithMember(long teamId);

    @Query("""
            select tm from TeamMember tm join fetch tm.team
            where tm.member.id = :memberId order by tm.joinedAt, tm.id""")
    List<TeamMember> findAllByMemberIdWithTeam(long memberId);
}
