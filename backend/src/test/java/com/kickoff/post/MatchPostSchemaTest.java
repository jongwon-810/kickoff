package com.kickoff.post;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostFormat;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.support.TestcontainersConfig;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.repository.TeamRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/** 모집글 테이블과 팀 평판 컬럼이 엔티티와 맞는지 확인한다. */
@SpringBootTest
@Import(TestcontainersConfig.class)
class MatchPostSchemaTest {

    @Autowired
    MatchPostRepository matchPosts;

    @Autowired
    TeamRepository teams;

    @Autowired
    StadiumRepository stadiums;

    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        matchPosts.deleteAll();
        teams.deleteAll();
        stadiums.deleteAll();
    }

    @Test
    void 모집글을_저장하고_다시_읽으면_값이_같다() {
        var team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
        var stadium = stadiums.save(new Stadium("손기정체육공원", "서울특별시 중구 손기정로 101", "서울 중구",
                37.5555, 126.9666, Surface.UNKNOWN, StadiumSource.PUBLIC, "key-son"));
        var matchAt = Instant.now().plus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MILLIS);

        var saved = matchPosts.saveAndFlush(new MatchPost(team, stadium, matchAt, 150, FeePolicy.SPLIT, "아침 같이 먹어요"));
        var found = matchPosts.findById(saved.getId()).orElseThrow();

        assertThat(found.getMatchAt()).isEqualTo(matchAt);
        assertThat(found.getDurationMin()).isEqualTo(150);
        assertThat(found.getFeePolicy()).isEqualTo(FeePolicy.SPLIT);
        assertThat(found.getNote()).isEqualTo("아침 같이 먹어요");
        assertThat(found.getStatus()).isEqualTo(PostStatus.OPEN);
        assertThat(found.getFormat()).isEqualTo(PostFormat.ELEVEN);
    }

    @Test
    void 팀의_평판_컬럼은_0으로_시작한다() {
        var team = teams.saveAndFlush(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
        var found = teams.findById(team.getId()).orElseThrow();

        assertThat(found.getMannerScoreSum()).isZero();
        assertThat(found.getReviewCount()).isZero();
        assertThat(found.getLateCancelCount()).isZero();
        assertThat(found.getNoShowCount()).isZero();
    }
}
