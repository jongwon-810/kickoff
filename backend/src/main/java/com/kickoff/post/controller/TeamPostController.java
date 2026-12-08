package com.kickoff.post.controller;

import com.kickoff.global.page.PagedResponse;
import com.kickoff.post.dto.TeamPostResponse;
import com.kickoff.post.service.PostService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 팀이 올린 글. 그 팀의 팀장·운영진만 볼 수 있다(로그인 필요). */
@RestController
@RequestMapping("/api/v1/teams/{teamId}/posts")
public class TeamPostController {

    private final PostService postService;

    public TeamPostController(PostService postService) {
        this.postService = postService;
    }

    /** 모집 중인 글과 최근 30일 안에 시작한 마감 글을 시작이 이른 순으로, 받은 신청 수와 함께 돌려준다. */
    @GetMapping
    public PagedResponse<TeamPostResponse> list(@AuthenticationPrincipal Jwt jwt, @PathVariable long teamId,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return PagedResponse.from(postService.listForTeam(Long.parseLong(jwt.getSubject()), teamId, page, size),
                TeamPostResponse::from);
    }
}
