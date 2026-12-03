package com.kickoff.stadium.controller;

import com.kickoff.global.page.PagedResponse;
import com.kickoff.stadium.dto.NearbyStadiumResponse;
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

    /** 이름·주소 검색. 반경 검색의 조건이 함께 오면 어느 쪽에도 맞지 않아 400이다. */
    @GetMapping(params = {"keyword", "!lat", "!lng", "!radius"})
    public PagedResponse<StadiumResponse> search(@RequestParam String keyword,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return PagedResponse.from(stadiumService.search(keyword, page, size), StadiumResponse::from);
    }

    /** 반경 검색. radius는 미터(1~20,000)이고 가까운 순으로 돌려준다. */
    @GetMapping(params = {"lat", "lng", "radius", "!keyword"})
    public PagedResponse<NearbyStadiumResponse> searchNearby(@RequestParam double lat, @RequestParam double lng,
            @RequestParam int radius, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return PagedResponse.from(stadiumService.searchNearby(lat, lng, radius, page, size),
                NearbyStadiumResponse::from);
    }

    @GetMapping("/{stadiumId}")
    public StadiumResponse get(@PathVariable long stadiumId) {
        return StadiumResponse.from(stadiumService.get(stadiumId));
    }
}
