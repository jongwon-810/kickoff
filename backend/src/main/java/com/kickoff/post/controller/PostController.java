package com.kickoff.post.controller;

import com.kickoff.global.page.PagedResponse;
import com.kickoff.post.domain.PostSort;
import com.kickoff.post.dto.CreatePostRequest;
import com.kickoff.post.dto.PostResponse;
import com.kickoff.post.dto.UpdatePostRequest;
import com.kickoff.post.service.PostService;
import com.kickoff.post.repository.PostSearch;
import com.kickoff.team.domain.SkillLevel;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 모집글. 목록과 상세는 로그인 없이 볼 수 있다(SecurityConfig). */
@RestController
@RequestMapping("/api/v1/posts")
public class PostController {

    private final PostService postService;

    public PostController(PostService postService) {
        this.postService = postService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PostResponse create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreatePostRequest request) {
        // 올린 사람은 주최 팀의 팀장·운영진이므로 관리할 수 있다.
        return PostResponse.from(postService.create(memberId(jwt), request), null, true);
    }

    /**
     * 목록. date는 한국 시간 하루(yyyy-MM-dd), region은 구장의 지역, skillLevel은 주최 팀의 실력이다.
     * lat·lng를 함께 보내면 각 글에 구장까지의 거리(미터)가 붙고, sort=DISTANCE는 이 값이 있어야 한다.
     * excludeTeamIds(쉼표로 구분)에 든 팀이 올린 글은 뺀다. 로그인과 관계없이 보낸 값만 따른다.
     */
    @GetMapping
    public PagedResponse<PostResponse> list(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) SkillLevel skillLevel,
            @RequestParam(defaultValue = "TIME") PostSort sort,
            @RequestParam(required = false) Double lat, @RequestParam(required = false) Double lng,
            @RequestParam(required = false) List<Long> excludeTeamIds,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        var search = new PostSearch(date, region == null || region.isBlank() ? null : region, skillLevel, sort, lat, lng,
                excludeTeamIds, page, size);
        return PagedResponse.from(postService.search(search),
                item -> PostResponse.from(item.post(), item.distanceMeters(), null));
    }

    @PatchMapping("/{postId}")
    public PostResponse update(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId,
            @Valid @RequestBody UpdatePostRequest request) {
        return PostResponse.from(postService.update(memberId(jwt), postId, request), null, true);
    }

    @DeleteMapping("/{postId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
        postService.cancel(memberId(jwt), postId);
    }

    /** 로그인하지 않았으면 jwt가 null이고, 관리할 수 없다고 나온다. */
    @GetMapping("/{postId}")
    public PostResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable long postId) {
        var post = postService.get(postId);
        var memberId = jwt == null ? null : Long.valueOf(jwt.getSubject());
        return PostResponse.from(post, null, postService.canManage(memberId, post))
                .withRequestCount(postService.requestCount(postId));
    }

    private static long memberId(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
