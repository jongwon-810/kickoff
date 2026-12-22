package com.kickoff.request.repository;

import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface MatchRequestRepository extends JpaRepository<MatchRequest, Long> {

    Optional<MatchRequest> findByPostIdAndApplicantTeamId(long postId, long applicantTeamId);

    /** 글의 신청을 최신순으로, 응답에 필요한 신청 팀·글·글의 주최 팀·구장과 함께 읽는다(N+1 방지). */
    @Query("""
            select r from MatchRequest r
            join fetch r.applicantTeam
            join fetch r.post p join fetch p.hostTeam join fetch p.stadium
            where p.id = :postId
            order by r.createdAt desc, r.id desc""")
    List<MatchRequest> findAllByPostIdWithTeams(long postId);

    /**
     * 팀이 보낸 신청 중 아직 시작하지 않은 글(now 이후)의 것을 최신순으로 한 페이지 읽는다. 시작한 글은 경기 탭에서 본다.
     * 연관은 위와 같이 함께 읽는다.
     */
    @Query(value = """
            select r from MatchRequest r
            join fetch r.applicantTeam
            join fetch r.post p join fetch p.hostTeam join fetch p.stadium
            where r.applicantTeam.id = :teamId and p.matchAt > :now
            order by r.createdAt desc, r.id desc""",
            countQuery = """
            select count(r) from MatchRequest r
            where r.applicantTeam.id = :teamId and r.post.matchAt > :now""")
    Page<MatchRequest> findPageByApplicantTeamId(long teamId, Instant now, Pageable pageable);

    /**
     * 글에 낸 신청 중 memberId가 roles 역할로 속한 팀의 신청을 최신순으로 읽는다. 연관은 위와 같이 함께 읽는다.
     * 화면이 "이 글에 우리 팀이 이미 신청했나"를 팀마다 묻지 않고 한 번에 알기 위한 조회다.
     */
    @Query("""
            select r from MatchRequest r
            join fetch r.applicantTeam t
            join fetch r.post p join fetch p.hostTeam join fetch p.stadium
            where p.id = :postId
              and exists (select tm.id from TeamMember tm
                          where tm.team.id = t.id and tm.member.id = :memberId and tm.role in :roles)
            order by r.createdAt desc, r.id desc""")
    List<MatchRequest> findAllByPostIdAndManagerMemberId(long postId, long memberId, List<TeamRole> roles);

    /**
     * 팀이 주최한 글에 온 신청을 한 페이지 읽는다. 대기 중인 신청이 먼저, 그다음 최신순이다.
     * 취소한 신청과 지운 글의 신청은 주최 팀이 볼 이유가 없어 빼고, 이미 시작한 글(matchAt이 now 이하)도 뺀다.
     * 연관은 위와 같이 함께 읽는다.
     */
    @Query(value = """
            select r from MatchRequest r
            join fetch r.applicantTeam
            join fetch r.post p join fetch p.hostTeam join fetch p.stadium
            where p.hostTeam.id = :teamId and p.matchAt > :now
              and r.status <> com.kickoff.request.domain.RequestStatus.CANCELED
              and p.status <> com.kickoff.post.domain.PostStatus.CANCELED
            order by case when r.status = com.kickoff.request.domain.RequestStatus.PENDING then 0 else 1 end,
                     r.createdAt desc, r.id desc""",
            countQuery = """
            select count(r) from MatchRequest r
            where r.post.hostTeam.id = :teamId and r.post.matchAt > :now
              and r.status <> com.kickoff.request.domain.RequestStatus.CANCELED
              and r.post.status <> com.kickoff.post.domain.PostStatus.CANCELED""")
    Page<MatchRequest> findPageReceivedByHostTeamId(long teamId, Instant now, Pageable pageable);

    /** 글별·상태별 신청 수의 한 줄. */
    interface PostStatusCount {

        Long getPostId();

        RequestStatus getStatus();

        Long getTotal();
    }

    /** 글들의 신청 수를 글·상태별로 한 번에 센다. 취소한 신청은 주최 팀에게 의미가 없어 세지 않는다. */
    @Query("""
            select r.post.id as postId, r.status as status, count(r) as total
            from MatchRequest r
            where r.post.id in :postIds and r.status <> com.kickoff.request.domain.RequestStatus.CANCELED
            group by r.post.id, r.status""")
    List<PostStatusCount> countByPostIds(Collection<Long> postIds);

    boolean existsByPostIdAndStatus(long postId, RequestStatus status);

    /**
     * 글의 대기 신청을 모두 거절 상태로 바꾼다. 영속성 컨텍스트를 비우지 않는다. 비우면 이미 읽은 글이 분리되어
     * 뒤이은 상태 변경이 저장되지 않는다.
     */
    /** 그 글의 대기 신청 팀 id. 일괄 거절(rejectPendingByPostId) 전에 읽어 알림을 보낸다. */
    @Query("""
            select r.applicantTeam.id from MatchRequest r
            where r.post.id = :postId and r.status = com.kickoff.request.domain.RequestStatus.PENDING""")
    List<Long> findPendingApplicantTeamIds(long postId);

    @Modifying
    @Query("""
            update MatchRequest r set r.status = com.kickoff.request.domain.RequestStatus.REJECTED
            where r.post.id = :postId and r.status = com.kickoff.request.domain.RequestStatus.PENDING""")
    int rejectPendingByPostId(long postId);

    /** 팀을 지우거나 가리기 전에 그 팀이 낸 신청을 지운다(FK). 수락되어 경기가 된 신청은 기록으로 남는다. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            delete from MatchRequest r
            where r.applicantTeam.id = :teamId
              and r.status <> com.kickoff.request.domain.RequestStatus.ACCEPTED""")
    void deleteNotAcceptedByApplicantTeamId(long teamId);

    /** 팀을 지우거나 가리기 전에, 경기가 생기지 않은 그 팀의 글에 온 신청을 지운다(FK). */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            delete from MatchRequest r
            where r.post.id in (select p.id from MatchPost p
                                where p.hostTeam.id = :teamId
                                  and not exists (select g.id from Game g where g.post.id = p.id))""")
    void deleteAllWithoutGameByHostTeamId(long teamId);

    /** 수락이 잠글 대상의 id. 주최 팀·신청 팀·글은 바뀌지 않는 값(updatable = false)이라 잠그기 전에 읽어도 안전하다. */
    interface AcceptKeys {

        Long getPostId();

        Long getHostTeamId();

        Long getApplicantTeamId();
    }

    /** 수락할 신청의 글·팀 id만 읽는다. 엔티티를 읽으면 잠근 뒤에도 옛 상태가 남는다. */
    @Query("""
            select r.post.id as postId, r.post.hostTeam.id as hostTeamId, r.applicantTeam.id as applicantTeamId
            from MatchRequest r where r.id = :requestId""")
    Optional<AcceptKeys> findAcceptKeysById(long requestId);

    /** 글 id만 읽는다. 엔티티를 미리 읽으면 글을 잠근 뒤에도 옛 상태가 남는다. */
    @Query("select r.post.id from MatchRequest r where r.id = :requestId")
    Optional<Long> findPostIdById(long requestId);
}
