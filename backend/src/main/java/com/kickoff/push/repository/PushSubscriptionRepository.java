package com.kickoff.push.repository;

import com.kickoff.push.domain.PushSubscription;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface PushSubscriptionRepository extends JpaRepository<PushSubscription, Long> {

    Optional<PushSubscription> findByEndpoint(String endpoint);

    List<PushSubscription> findByMemberIdIn(Collection<Long> memberIds);

    @Transactional
    @Modifying
    @Query("delete from PushSubscription s where s.endpoint = :endpoint")
    int deleteByEndpoint(String endpoint);

    @Transactional
    @Modifying
    @Query("delete from PushSubscription s where s.endpoint = :endpoint and s.memberId = :memberId")
    int deleteByEndpointAndMemberId(String endpoint, long memberId);
}
