package com.kickoff.push.dto;

import jakarta.validation.constraints.NotBlank;

public record RemoveSubscriptionRequest(@NotBlank String endpoint) {
}
