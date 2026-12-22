package com.kickoff.member.dto;

/** 로그아웃 본문(선택). pushEndpoint가 있으면 그 기기의 푸시 구독도 지운다. */
public record LogoutRequest(String pushEndpoint) {
}
