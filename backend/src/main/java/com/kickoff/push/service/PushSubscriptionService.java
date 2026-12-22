package com.kickoff.push.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.push.crypto.EcKeys;
import com.kickoff.push.domain.PushSubscription;
import com.kickoff.push.dto.SubscribeRequest;
import com.kickoff.push.repository.PushSubscriptionRepository;
import java.net.URI;
import java.net.URISyntaxException;
import java.time.Clock;
import java.util.List;
import java.util.Locale;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** 기기 구독 저장과 삭제(알림 설계 7.2). */
@Service
public class PushSubscriptionService {

    static final int MAX_ENDPOINT = 500;
    /** 서버가 이 주소로 요청을 보내므로, 알려진 푸시 서비스만 받는다(임의 주소로 보내게 만드는 것을 막는다). */
    static final List<String> EXACT_HOSTS = List.of("fcm.googleapis.com", "web.push.apple.com");
    static final List<String> HOST_SUFFIXES = List.of(".push.apple.com", ".push.services.mozilla.com",
            ".notify.windows.com");

    private final PushSubscriptionRepository subscriptions;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public PushSubscriptionService(PushSubscriptionRepository subscriptions, TransactionTemplate transactions,
            Clock clock) {
        this.subscriptions = subscriptions;
        this.transactions = transactions;
        this.clock = clock;
    }

    /** 같은 endpoint가 있으면 그 행을 지금 회원과 새 키로 바꾼다. 형식이 틀리면 INVALID_INPUT. */
    public void subscribe(long memberId, SubscribeRequest request) {
        var endpoint = request.endpoint();
        var keys = request.keys();
        if (!allowedEndpoint(endpoint) || !validKey(keys.p256dh(), 65, (byte) 0x04) || !validKey(keys.auth(), 16, null)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        try {
            transactions.executeWithoutResult(status -> save(memberId, endpoint, keys));
        } catch (DataIntegrityViolationException e) {
            // 같은 기기에서 동시에 두 번 저장해 유일 키에 걸렸다. 먼저 저장된 행을 바꾼다.
            transactions.executeWithoutResult(status -> save(memberId, endpoint, keys));
        }
    }

    /** 끄기: 내 구독만 지운다. 남의 것이거나 없어도 조용히 끝난다. */
    @Transactional
    public void remove(long memberId, String endpoint) {
        subscriptions.deleteByEndpointAndMemberId(endpoint, memberId);
    }

    /** 로그아웃: 그 기기의 구독을 지운다. 로그인 없이 부르는 API라 endpoint(추측할 수 없는 주소)로만 찾는다. */
    @Transactional
    public void removeOnLogout(String endpoint) {
        if (endpoint != null && !endpoint.isBlank()) {
            subscriptions.deleteByEndpoint(endpoint);
        }
    }

    private void save(long memberId, String endpoint, SubscribeRequest.Keys keys) {
        var now = clock.instant();
        subscriptions.findByEndpoint(endpoint).ifPresentOrElse(
                existing -> existing.renew(memberId, keys.p256dh(), keys.auth(), now),
                () -> subscriptions.saveAndFlush(
                        new PushSubscription(memberId, endpoint, keys.p256dh(), keys.auth(), now)));
    }

    static boolean allowedEndpoint(String endpoint) {
        if (endpoint == null || endpoint.length() > MAX_ENDPOINT) {
            return false;
        }
        URI uri;
        try {
            uri = new URI(endpoint);
        } catch (URISyntaxException e) {
            return false;
        }
        if (!"https".equals(uri.getScheme()) || uri.getHost() == null || uri.getPort() != -1
                || uri.getRawUserInfo() != null) {
            return false;
        }
        var host = uri.getHost().toLowerCase(Locale.ROOT);
        return EXACT_HOSTS.contains(host) || HOST_SUFFIXES.stream().anyMatch(host::endsWith);
    }

    private static boolean validKey(String text, int length, Byte first) {
        try {
            var bytes = EcKeys.base64Url(text);
            return bytes.length == length && (first == null || bytes[0] == first);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
