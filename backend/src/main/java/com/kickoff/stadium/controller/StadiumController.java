package com.kickoff.stadium.controller;

import com.kickoff.global.page.PagedResponse;
import com.kickoff.stadium.dto.StadiumResponse;
import com.kickoff.stadium.service.StadiumService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 구장 조회. 로그인 없이 볼 수 있다(SecurityConfig). */
@RestController
@RequestMapping("/api/v1/stadiums")
public class StadiumController {

    private final StadiumService stadiumService;

    public StadiumController(StadiumService stadiumService) {
        this.stadiumService = stadiumService;
    }

    @GetMapping
    public PagedResponse<StadiumResponse> search(@RequestParam String keyword,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return PagedResponse.from(stadiumService.search(keyword, page, size), StadiumResponse::from);
    }

    @GetMapping("/{stadiumId}")
    public StadiumResponse get(@PathVariable long stadiumId) {
        return StadiumResponse.from(stadiumService.get(stadiumId));
    }
}
