package com.kickoff.push.dto;

/** VAPID 공개 키. 서버에서 푸시가 꺼져 있으면 null. */
public record PublicKeyResponse(String publicKey) {
}
