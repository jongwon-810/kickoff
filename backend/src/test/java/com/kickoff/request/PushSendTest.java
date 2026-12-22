package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.service.RequestService;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** 알림이 커밋된 뒤 다른 스레드에서 기기로 푸시가 간다. 실패해도 원래 동작은 성공한다(알림 설계 7.2). */
class PushSendTest extends PushTestSupport {

    static final Duration WAIT = Duration.ofSeconds(5);

    @Autowired
    RequestService requestService;

    @Autowired
    PlatformTransactionManager transactionManager;

    Device subscribe(long memberId) {
        var device = Device.create();
        assertThat(post("/api/v1/push/subscriptions", memberId, device.subscribeBody()))
                .hasStatus(HttpStatus.NO_CONTENT);
        return device;
    }

    long openPost() {
        return newPost(home, stadium, Instant.now().plus(3, ChronoUnit.DAYS)).getId();
    }

    String applyBody() {
        return "{\"applicantTeamId\":" + away.getId() + "}";
    }

    @Test
    void 신청하면_글_팀장_기기로_푸시가_간다() throws Exception {
        var device = subscribe(homeLeaderId);
        var postId = openPost();

        assertThat(post("/api/v1/posts/" + postId + "/requests", awayLeaderId, applyBody()))
                .hasStatus(HttpStatus.CREATED);

        var sent = pushClient.await(device.endpoint(), 1, WAIT);
        assertThat(sent).hasSize(1);
        var request = sent.getFirst();
        assertThat(request.headers().get("Authorization")).startsWith("vapid t=");
        assertThat(request.headers()).containsEntry("Content-Encoding", "aes128gcm").containsEntry("TTL", "86400");
        var message = notifications.findAll().stream().filter(n -> n.getMemberId() == homeLeaderId)
                .findFirst().orElseThrow().getMessage();
        assertThat(device.decrypt(request.body())).isEqualTo(
                "{\"title\":\"킥오프\",\"body\":\"" + message + "\",\"url\":\"/requests?post=" + postId + "\"}");
    }

    @Test
    void 푸시가_실패해도_신청은_성공한다() throws Exception {
        var device = subscribe(homeLeaderId);
        pushClient.failure = new IOException("푸시 서버에 닿지 않음");
        var postId = openPost();

        assertThat(post("/api/v1/posts/" + postId + "/requests", awayLeaderId, applyBody()))
                .hasStatus(HttpStatus.CREATED);

        assertThat(pushClient.await(device.endpoint(), 1, WAIT)).hasSize(1);
        assertThat(matchRequests.count()).isEqualTo(1);
        assertThat(notifications.count()).isPositive();
    }

    @Test
    void 푸시_서버가_멈춰도_응답은_바로_온다() throws Exception {
        var device = subscribe(homeLeaderId);
        pushClient.delay = Duration.ofSeconds(3);
        var postId = openPost();

        var started = System.nanoTime();
        assertThat(post("/api/v1/posts/" + postId + "/requests", awayLeaderId, applyBody()))
                .hasStatus(HttpStatus.CREATED);
        assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofSeconds(1));
        assertThat(pushClient.await(device.endpoint(), 1, WAIT)).hasSize(1);
    }

    @Test
    void 원래_동작이_되돌려지면_푸시가_없다() throws Exception {
        var device = subscribe(homeLeaderId);
        var postId = openPost();

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            requestService.apply(awayLeaderId, postId, new ApplyRequest(away.getId(), null));
            status.setRollbackOnly();
        });

        assertThat(pushClient.await(device.endpoint(), 1, Duration.ofSeconds(1))).isEmpty();
        assertThat(notifications.count()).isZero();
    }

    @Test
    void 사라진_구독이면_지운다() throws Exception {
        var gone = subscribe(homeLeaderId);
        pushClient.status = 410;
        var postId = openPost();

        post("/api/v1/posts/" + postId + "/requests", awayLeaderId, applyBody());

        assertThat(pushClient.await(gone.endpoint(), 1, WAIT)).hasSize(1);
        var deadline = System.nanoTime() + WAIT.toNanos();
        while (pushSubscriptions.findByEndpoint(gone.endpoint()).isPresent() && System.nanoTime() < deadline) {
            Thread.sleep(50);
        }
        assertThat(pushSubscriptions.findByEndpoint(gone.endpoint())).isEmpty();
    }

    @Test
    void 서버_오류면_구독을_남긴다() throws Exception {
        var device = subscribe(homeLeaderId);
        pushClient.status = 500;
        var postId = openPost();

        post("/api/v1/posts/" + postId + "/requests", awayLeaderId, applyBody());

        assertThat(pushClient.await(device.endpoint(), 1, WAIT)).hasSize(1);
        Thread.sleep(500);
        assertThat(pushSubscriptions.findByEndpoint(device.endpoint())).isPresent();
    }

    @Test
    void 한_회원의_여러_기기에_다_보낸다() throws Exception {
        var phone = subscribe(homeLeaderId);
        var laptop = subscribe(homeLeaderId);
        var postId = openPost();

        post("/api/v1/posts/" + postId + "/requests", awayLeaderId, applyBody());

        assertThat(pushClient.await(phone.endpoint(), 1, WAIT)).hasSize(1);
        assertThat(pushClient.await(laptop.endpoint(), 1, WAIT)).hasSize(1);
    }
}
