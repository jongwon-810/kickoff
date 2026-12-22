package com.kickoff.team.repository;

import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TeamMemberRepository extends JpaRepository<TeamMember, Long> {

    /** 팀과 그 팀의 팀원 수. 팀원이 없는 팀은 결과에 없다. */
    interface TeamCount {
        Long getTeamId();

        long getTotal();
    }

    /** 팀 id 묶음의 팀원 수를 한 번에 센다(목록에서 팀마다 쿼리가 늘지 않게 한다). */
    @Query("select tm.team.id as teamId, count(tm) as total from TeamMember tm where tm.team.id in :teamIds group by tm.team.id")
    List<TeamCount> countByTeamIds(Collection<Long> teamIds);

    long countByTeamId(long teamId);

    boolean existsByTeamIdAndMemberId(long teamId, long memberId);

    // 응답에 닉네임이 필요한 호출이 있어 회원을 함께 읽는다(트랜잭션 밖에서는 지연 로딩이 안 된다).
    @Query("select tm from TeamMember tm join fetch tm.member where tm.team.id = :teamId and tm.member.id = :memberId")
    Optional<TeamMember> findByTeamIdAndMemberId(long teamId, long memberId);

    /**
     * 팀을 지우기 전에 팀원 행을 지운다(FK). 이미 읽어 둔 팀원 엔티티가 지워진 행을 가리킨 채 남지 않도록
     * 먼저 반영하고 컨텍스트를 비운다.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from TeamMember tm where tm.team.id = :teamId")
    void deleteAllByTeamId(long teamId);

    /** 팀에서의 내 역할만 읽는다(팀원이 아니면 비어 있다). */
    @Query("select tm.role from TeamMember tm where tm.team.id = :teamId and tm.member.id = :memberId")
    Optional<TeamRole> findRoleByTeamIdAndMemberId(long teamId, long memberId);

    /** 팀의 팀장과 그 회원(닉네임·전화번호)을 읽는다. 가려진 팀처럼 팀장이 없으면 비어 있다. */
    @Query("""
            select tm from TeamMember tm join fetch tm.member
            where tm.team.id = :teamId and tm.role = com.kickoff.team.domain.TeamRole.LEADER""")
    Optional<TeamMember> findLeaderWithMember(long teamId);

    /** 알림 받을 사람: 그 팀에서 역할이 roles 중 하나인 회원 id. */
    @Query("select tm.member.id from TeamMember tm where tm.team.id = :teamId and tm.role in :roles")
    List<Long> findMemberIdsByTeamIdAndRoleIn(long teamId, Collection<TeamRole> roles);

    boolean existsByMemberIdAndRole(long memberId, TeamRole role);

    boolean existsByTeamIdAndMemberIdAndRoleIn(long teamId, long memberId, Collection<TeamRole> roles);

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
