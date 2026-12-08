package com.kickoff.team.service;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.team.domain.Formations;
import com.kickoff.team.domain.Team;
import com.kickoff.team.dto.TeamListItemResponse;
import com.kickoff.team.dto.TeamProfileResponse;
import com.kickoff.team.dto.TeamProfileResponse.RecentGame;
import com.kickoff.team.dto.TeamProfileResponse.Result;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import com.kickoff.team.repository.TeamSearch;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 로그인 없이 보는 팀 탭: 팀 목록과 팀 상세. */
@Service
public class TeamBrowseService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int RECENT_GAME_COUNT = 3;

    private final TeamRepository teams;
    private final TeamMemberRepository teamMembers;
    private final MatchPostRepository matchPosts;
    private final GameRepository games;

    public TeamBrowseService(TeamRepository teams, TeamMemberRepository teamMembers, MatchPostRepository matchPosts,
            GameRepository games) {
        this.teams = teams;
        this.teamMembers = teamMembers;
        this.matchPosts = matchPosts;
        this.games = games;
    }

    /**
     * 매너 높은 순 팀 목록. 팀원 수·전적·모집 중 여부는 이 페이지의 팀 id 묶음으로 한 번씩 읽어 팀마다 쿼리가 늘지 않게 한다.
     * 포메이션이나 페이지 값이 올바르지 않으면 INVALID_INPUT이다.
     */
    @Transactional(readOnly = true)
    public Page<TeamListItemResponse> search(TeamSearch search) {
        boolean formationValid = search.formation() == null || Formations.ELEVEN.contains(search.formation())
                || Formations.SIX.contains(search.formation());
        if (!formationValid || search.page() < 0 || search.size() < 1 || search.size() > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        var now = Instant.now();
        var found = teams.search(search.q(), search.region(), search.skillLevel(), search.formation(),
                search.openOnly(), now, PageRequest.of(search.page(), search.size()));
        var ids = found.getContent().stream().map(Team::getId).toList();
        if (ids.isEmpty()) {
            return new PageImpl<>(List.of(), found.getPageable(), found.getTotalElements());
        }
        Map<Long, Long> counts = teamMembers.countByTeamIds(ids).stream()
                .collect(Collectors.toMap(row -> row.getTeamId(), row -> row.getTotal()));
        Map<Long, GameRepository.TeamIdRecord> records = games.findRecordsByTeamIds(ids).stream()
                .collect(Collectors.toMap(GameRepository.TeamIdRecord::getTeamId, Function.identity()));
        Set<Long> recruiting = Set.copyOf(matchPosts.findRecruitingTeamIds(ids, now));
        return found.map(team -> {
            var record = records.get(team.getId());
            return TeamListItemResponse.of(team, counts.getOrDefault(team.getId(), 0L).intValue(),
                    record == null ? 0 : (int) record.getWins(), record == null ? 0 : (int) record.getDraws(),
                    record == null ? 0 : (int) record.getLosses(), recruiting.contains(team.getId()));
        });
    }

    /** 팀 상세. 없거나 가려진 팀은 NOT_FOUND다. */
    @Transactional(readOnly = true)
    public TeamProfileResponse profile(long teamId) {
        var team = teams.findById(teamId).filter(found -> found.getDeletedAt() == null)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var places = games.findPlayPlaces(teamId, PageRequest.of(0, 1));
        var place = places.isEmpty() ? null
                : new TeamProfileResponse.PlayPlace(places.get(0).getName(), places.get(0).getRegion());
        boolean recruiting = !matchPosts.findRecruitingTeamIds(List.of(teamId), Instant.now()).isEmpty();
        var recent = games.findPageByTeamId(teamId, List.of(GameStatus.FINISHED),
                PageRequest.of(0, RECENT_GAME_COUNT, Sort.by(Sort.Direction.DESC, "matchAt", "id")))
                .getContent().stream().filter(game -> game.getHomeScore() != null && game.getAwayScore() != null)
                .map(game -> recentGame(game, teamId)).toList();
        return TeamProfileResponse.of(team, place, (int) teamMembers.countByTeamId(teamId), recruiting, recent);
    }

    private static RecentGame recentGame(Game game, long teamId) {
        boolean home = game.getHomeTeam().getId() == teamId;
        int mine = home ? game.getHomeScore() : game.getAwayScore();
        int theirs = home ? game.getAwayScore() : game.getHomeScore();
        var opponent = home ? game.getAwayTeam() : game.getHomeTeam();
        var result = mine > theirs ? Result.WIN : mine == theirs ? Result.DRAW : Result.LOSS;
        return new RecentGame(game.getId(), game.getMatchAt(), opponent.getName(), result);
    }
}
