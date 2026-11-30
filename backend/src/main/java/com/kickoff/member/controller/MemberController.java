package com.kickoff.member.controller;

import com.kickoff.member.dto.MemberResponse;
import com.kickoff.member.dto.UpdateMemberRequest;
import com.kickoff.member.service.MemberService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 로그인한 회원 본인의 정보. 회원 id는 요청이 아니라 토큰에서 꺼낸다. */
@RestController
@RequestMapping("/api/v1/members/me")
public class MemberController {

    private final MemberService memberService;

    public MemberController(MemberService memberService) {
        this.memberService = memberService;
    }

    @GetMapping
    public MemberResponse me(@AuthenticationPrincipal Jwt jwt) {
        return MemberResponse.from(memberService.get(memberId(jwt)));
    }

    @PatchMapping
    public MemberResponse update(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody UpdateMemberRequest request) {
        return MemberResponse.from(memberService.update(memberId(jwt), request));
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
