package com.kickoff.request.service;

import com.kickoff.request.domain.MatchRequest;

/** 목록의 신청 한 건과, 수락돼 경기가 생겼다면 그 경기 id(아니면 null). */
public record RequestView(MatchRequest request, Long gameId) {
}
