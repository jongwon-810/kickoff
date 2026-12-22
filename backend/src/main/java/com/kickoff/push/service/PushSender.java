package com.kickoff.push.service;

import com.kickoff.push.PushProperties;
import com.kickoff.push.crypto.EcKeys;
import com.kickoff.push.crypto.VapidSigner;
import com.kickoff.push.crypto.WebPushEncryption;
import com.kickoff.push.domain.PushSubscription;
import com.kickoff.push.repository.PushSubscriptionRepository;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import tools.jackson.databind.json.JsonMapper;

/**
 * 알림을 기기로 보낸다(알림 설계 7.2). 원래 동작의 트랜잭션이 커밋된 뒤 발송 스레드에서 돌므로, 여기서 무슨 일이
 * 나도 원래 동작은 이미 끝나 있다. 실패는 로그만 남기고 다시 보내지 않는다(알림 목록에 남아 있다).
 */
@Component
public class PushSender {

    private static final Logger log = LoggerFactory.getLogger(PushSender.class);
    static final String TITLE = "킥오프";

    private final PushProperties properties;
    private final PushSubscriptionRepository subscriptions;
    private final PushClient client;
    private final JsonMapper json;
    private final Clock clock;
    private volatile VapidSigner signer;

    public PushSender(PushProperties properties, PushSubscriptionRepository subscriptions, PushClient client,
            JsonMapper json, Clock clock) {
        this.properties = properties;
        this.subscriptions = subscriptions;
        this.client = client;
        this.json = json;
        this.clock = clock;
    }

    @Async(PushAsyncConfig.EXECUTOR)
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void on(NotificationsCreated event) {
        if (!properties.enabled()) {
            return;
        }
        try {
            var byMember = event.items().stream()
                    .collect(Collectors.toMap(NotificationsCreated.Item::memberId, item -> item, (a, b) -> a));
            for (var subscription : subscriptions.findByMemberIdIn(byMember.keySet())) {
                send(subscription, byMember.get(subscription.getMemberId()));
            }
        } catch (RuntimeException e) {
            log.warn("푸시를 보내지 못했습니다.", e);
        }
    }

    private void send(PushSubscription subscription, NotificationsCreated.Item item) {
        try {
            var payload = new LinkedHashMap<String, String>();
            payload.put("title", TITLE);
            payload.put("body", item.message());
            payload.put("url", item.link());
            var body = WebPushEncryption.encrypt(json.writeValueAsString(payload).getBytes(StandardCharsets.UTF_8),
                    EcKeys.base64Url(subscription.getP256dh()), EcKeys.base64Url(subscription.getAuth()));
            var endpoint = URI.create(subscription.getEndpoint());
            var headers = Map.of(
                    "Authorization", signer().authorization(endpoint, clock.instant()),
                    "TTL", "86400",
                    "Content-Encoding", "aes128gcm",
                    "Content-Type", "application/octet-stream",
                    "Urgency", "normal");
            int status = client.post(endpoint, headers, body);
            if (status == 404 || status == 410) {
                // 기기가 구독을 해지했거나 만료됐다. 다시 보낼 곳이 아니다.
                subscriptions.deleteByEndpoint(subscription.getEndpoint());
            } else if (status < 200 || status >= 300) {
                log.warn("푸시 서비스가 {}를 돌려줬습니다(구독 {}).", status, subscription.getId());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("푸시 발송이 중단됐습니다(구독 {}).", subscription.getId());
        } catch (Exception e) {
            log.warn("푸시를 보내지 못했습니다(구독 {}).", subscription.getId(), e);
        }
    }

    private VapidSigner signer() {
        var current = signer;
        if (current == null) {
            current = new VapidSigner(EcKeys.publicKey(EcKeys.base64Url(properties.publicKey().strip())),
                    EcKeys.privateKey(EcKeys.base64Url(properties.privateKey().strip())), properties.subject());
            signer = current;
        }
        return current;
    }
}
