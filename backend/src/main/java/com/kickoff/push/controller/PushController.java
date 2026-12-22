package com.kickoff.push.controller;

import com.kickoff.push.PushProperties;
import com.kickoff.push.dto.PublicKeyResponse;
import com.kickoff.push.dto.RemoveSubscriptionRequest;
import com.kickoff.push.dto.SubscribeRequest;
import com.kickoff.push.service.PushSubscriptionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 이 기기에서 푸시 받기(알림 설계 6.3, 7.2). 공개 키만 로그인 없이 열려 있다. */
@RestController
public class PushController {

    private final PushSubscriptionService subscriptions;
    private final PushProperties properties;

    public PushController(PushSubscriptionService subscriptions, PushProperties properties) {
        this.subscriptions = subscriptions;
        this.properties = properties;
    }

    @GetMapping("/api/v1/push/public-key")
    public PublicKeyResponse publicKey() {
        return new PublicKeyResponse(properties.enabled() ? properties.publicKey().strip() : null);
    }

    @PostMapping("/api/v1/push/subscriptions")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void subscribe(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SubscribeRequest request) {
        subscriptions.subscribe(memberId(jwt), request);
    }

    @PostMapping("/api/v1/push/subscriptions/remove")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody RemoveSubscriptionRequest request) {
        subscriptions.remove(memberId(jwt), request.endpoint());
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
