package com.kickoff.push.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** 브라우저 PushSubscription.toJSON()의 endpoint와 keys. */
public record SubscribeRequest(@NotBlank String endpoint, @NotNull @Valid Keys keys) {

    public record Keys(@NotBlank String p256dh, @NotBlank String auth) {
    }
}
