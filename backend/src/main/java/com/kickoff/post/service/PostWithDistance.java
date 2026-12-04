package com.kickoff.post.service;

import com.kickoff.post.domain.MatchPost;

/** 목록의 글 한 건. distanceMeters는 기준 좌표를 보냈을 때만 있다. */
public record PostWithDistance(MatchPost post, Double distanceMeters) {
}
