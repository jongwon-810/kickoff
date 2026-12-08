package com.kickoff.post.repository;

import com.kickoff.post.domain.MatchPost;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface MatchPostRepository extends JpaRepository<MatchPost, Long> {

    /** 팀 id 묶음 중, 지금 모집 중인 글(시작 전)이 있는 팀의 id. */
    @Query("""
            select distinct p.hostTeam.id from MatchPost p
            where p.hostTeam.id in :teamIds and p.status = com.kickoff.post.domain.PostStatus.OPEN
              and p.matchAt > :now""")
    List<Long> findRecruitingTeamIds(Collection<Long> teamIds, Instant now);

    /** 상세와 응답 변환에 필요한 팀과 구장을 한 번에 읽는다(트랜잭션 밖에서는 지연 로딩이 안 된다). */
    @Query("select p from MatchPost p join fetch p.hostTeam join fetch p.stadium where p.id = :id")
    Optional<MatchPost> findWithHostAndStadiumById(long id);

    @Query("select p from MatchPost p join fetch p.hostTeam join fetch p.stadium where p.id in :ids")
    List<MatchPost> findAllWithHostAndStadiumByIdIn(Collection<Long> ids);

    /**
     * 팀이 주최한 글 중 모집 중인 글과, closedSince 이후에 시작한 마감(수락된) 글을 시작이 이른 순으로 한 페이지 읽는다.
     * 삭제·만료된 글은 빼고, 팀과 구장을 함께 읽는다(N+1 방지).
     */
    @Query(value = """
            select p from MatchPost p join fetch p.hostTeam join fetch p.stadium
            where p.hostTeam.id = :teamId
              and (p.status = com.kickoff.post.domain.PostStatus.OPEN
                   or (p.status = com.kickoff.post.domain.PostStatus.CLOSED and p.matchAt >= :closedSince))
            order by p.matchAt, p.id""",
            countQuery = """
            select count(p) from MatchPost p
            where p.hostTeam.id = :teamId
              and (p.status = com.kickoff.post.domain.PostStatus.OPEN
                   or (p.status = com.kickoff.post.domain.PostStatus.CLOSED and p.matchAt >= :closedSince))""")
    Page<MatchPost> findPageByHostTeamId(long teamId, Instant closedSince, Pageable pageable);

    /** 글 행을 잠그고 읽는다. 수정·삭제가 같은 글에서 차례로 처리되게 한다. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from MatchPost p where p.id = :id")
    Optional<MatchPost> findByIdForUpdate(long id);

    /**
     * 팀의 글을 모두 잠그고 읽는다. 팀을 지우기 전에 불러, 같은 때에 들어오는 신청이 글 잠금에서 기다렸다가
     * 사라진 글을 만나게 하고, 이미 들어온 신청은 커밋될 때까지 기다려 함께 지우게 한다.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from MatchPost p where p.hostTeam.id = :teamId")
    List<MatchPost> findAllByHostTeamIdForUpdate(long teamId);

    /** 팀을 지우거나 가리기 전에 그 팀의 글 중 경기가 생기지 않은 글을 지운다(FK). 경기가 생긴 글은 기록으로 남는다. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            delete from MatchPost p
            where p.hostTeam.id = :teamId
              and not exists (select g.id from Game g where g.post.id = p.id)""")
    void deleteAllWithoutGameByHostTeamId(long teamId);

    /** 시작 시각이 지났는데 아직 모집 중인 글의 id를 시작이 이른 순으로 읽는다. 만료 작업이 건별로 잠그고 처리한다. */
    @Query("""
            select p.id from MatchPost p
            where p.status = com.kickoff.post.domain.PostStatus.OPEN and p.matchAt <= :now
            order by p.matchAt, p.id""")
    List<Long> findExpiredOpenIds(Instant now, Pageable pageable);
}
