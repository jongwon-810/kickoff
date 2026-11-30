package com.kickoff.member.dto;

import com.kickoff.member.domain.Member;

public record MemberResponse(Long id, String email, String nickname, String phone) {

    public static MemberResponse from(Member member) {
        return new MemberResponse(member.getId(), member.getEmail(), member.getNickname(), member.getPhone());
    }
}
