package com.kickoff.team.controller;

import com.kickoff.team.dto.MyTeamResponse;
import com.kickoff.team.service.TeamService;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 주소는 내 정보 아래지만 다루는 것은 팀이라 team 패키지에 둔다. */
@RestController
@RequestMapping("/api/v1/members/me/teams")
public class MyTeamController {

    private final TeamService teamService;

    public MyTeamController(TeamService teamService) {
        this.teamService = teamService;
    }

    @GetMapping
    public List<MyTeamResponse> myTeams(@AuthenticationPrincipal Jwt jwt) {
        return teamService.myTeams(Long.parseLong(jwt.getSubject())).stream().map(MyTeamResponse::from).toList();
    }
}
