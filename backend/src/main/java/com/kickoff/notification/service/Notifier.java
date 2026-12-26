package com.kickoff.notification.service;

import static com.kickoff.notification.service.NotificationText.subject;
import static com.kickoff.notification.service.NotificationText.toward;
import static com.kickoff.notification.service.NotificationText.when;
import static com.kickoff.notification.service.NotificationText.with;

import com.kickoff.game.domain.Game;
import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.domain.NotificationType;
import com.kickoff.notification.repository.NotificationRepository;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import com.kickoff.push.service.NotificationsCreated;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 알림을 만드는 유일한 곳(알림 설계 5장). 서비스는 상태를 바꾼 뒤 같은 트랜잭션에서 사건별 메서드를 부르고,
 * 받는 사람·문구·링크는 여기서 정한다. 처리할 일이 있는 알림은 팀장·운영진만, 경기 일정과 결과는 팀원까지 받는다.
 * 행동한 회원은 받지 않고, 두 팀에 다 속한 회원은 한 사건에 한 건만 받는다(먼저 계산한 팀의 문구).
 * 원래 동작이 되돌려지면 알림도 없어지도록 트랜잭션 안에서만 부를 수 있다(MANDATORY).
 */
@Component
@Transactional(propagation = Propagation.MANDATORY)
public class Notifier {

    private static final List<TeamRole> MANAGERS = List.of(TeamRole.LEADER, TeamRole.MANAGER);
    private static final List<TeamRole> EVERYONE = List.of(TeamRole.values());

    private final NotificationRepository notifications;
    private final TeamMemberRepository teamMembers;
    private final ApplicationEventPublisher events;
    private final Clock clock;

    public Notifier(NotificationRepository notifications, TeamMemberRepository teamMembers,
            ApplicationEventPublisher events, Clock clock) {
        this.notifications = notifications;
        this.teamMembers = teamMembers;
        this.events = events;
        this.clock = clock;
    }

    public void requestReceived(MatchRequest request, long actorId) {
        var post = request.getPost();
        var applicant = request.getApplicantTeam().getName();
        new Batch(NotificationType.REQUEST_RECEIVED, "/requests?post=" + post.getId(), actorId, null)
                .to(post.getHostTeam().getId(), MANAGERS,
                        applicant + subject(applicant) + " " + when(post.getMatchAt()) + " 경기에 신청했어요")
                .save();
    }

    public void requestRejected(MatchRequest request, long actorId) {
        var post = request.getPost();
        var host = post.getHostTeam().getName();
        new Batch(NotificationType.REQUEST_REJECTED, postLink(post), actorId, null)
                .to(request.getApplicantTeam().getId(), MANAGERS, host + subject(host) + " 신청을 거절했어요")
                .save();
    }

    /** 수락으로 같은 글의 나머지 대기 신청이 거절됐을 때, 그 신청 팀들에게. */
    public void requestsClosedByAccept(MatchPost post, Collection<Long> applicantTeamIds, long actorId) {
        var batch = new Batch(NotificationType.REQUEST_REJECTED, postLink(post), actorId, null);
        var message = "다른 팀과 경기가 잡혀 " + when(post.getMatchAt()) + " 신청이 마감됐어요";
        applicantTeamIds.forEach(teamId -> batch.to(teamId, MANAGERS, message));
        batch.save();
    }

    /** 모집글을 지워 대기 신청이 거절됐을 때, 그 신청 팀들에게. */
    public void requestsClosedByPostDeleted(MatchPost post, Collection<Long> applicantTeamIds, long actorId) {
        var host = post.getHostTeam().getName();
        var batch = new Batch(NotificationType.REQUEST_REJECTED, postLink(post), actorId, null);
        var message = host + subject(host) + " " + when(post.getMatchAt()) + " 모집글을 내렸어요";
        applicantTeamIds.forEach(teamId -> batch.to(teamId, MANAGERS, message));
        batch.save();
    }

    public void gameConfirmed(Game game, long actorId) {
        var place = when(game.getMatchAt()) + " " + game.getPost().getStadium().getName() + ", ";
        bothTeams(game, NotificationType.GAME_CONFIRMED, actorId, null, EVERYONE,
                (opponent) -> place + opponent.getName() + with(opponent.getName()) + " 경기가 잡혔어요");
    }

    public void gameCanceled(Game game, Team by, long actorId) {
        var at = when(game.getMatchAt());
        var batch = new Batch(NotificationType.GAME_CANCELED, gameLink(game), actorId, null);
        var other = opponentOf(game, by);
        batch.to(by.getId(), EVERYONE, "우리 팀이 " + at + " " + other.getName() + "전을 취소했어요");
        batch.to(other.getId(), EVERYONE, by.getName() + subject(by.getName()) + " " + at + " 경기를 취소했어요");
        batch.save();
    }

    /** 점수는 둘째 줄에 받는 팀을 앞에 두고 팀 이름과 함께 쓴다. 경기 상세 화면의 순서와 같아야 헷갈리지 않는다. */
    public void resultProposed(Game game, Team by, long actorId) {
        var receiver = opponentOf(game, by);
        new Batch(NotificationType.RESULT_PROPOSED, gameLink(game), actorId, null)
                .to(receiver.getId(), MANAGERS, by.getName() + subject(by.getName()) + " 스코어를 입력했어요. 확인해 주세요\n"
                        + receiver.getName() + " " + scoreOf(game, receiver) + " : " + scoreOf(game, by) + " "
                        + by.getName())
                .save();
    }

    public void resultDisputed(Game game, Team by, long actorId) {
        new Batch(NotificationType.RESULT_DISPUTED, gameLink(game), actorId, null)
                .to(opponentOf(game, by).getId(), MANAGERS, by.getName() + subject(by.getName()) + " 스코어에 이의를 냈어요")
                .save();
    }

    /** 확인 또는 72시간 자동 확정. 자동이면 actorId가 null이고 두 팀 모두 받는다. 점수는 받는 팀 쪽을 앞에 쓴다. */
    public void resultConfirmed(Game game, Long actorId) {
        var batch = new Batch(NotificationType.RESULT_CONFIRMED, gameLink(game), actorId, null);
        var home = game.getHomeTeam();
        var away = game.getAwayTeam();
        var homeView = game.getHomeScore() + ":" + game.getAwayScore();
        var awayView = game.getAwayScore() + ":" + game.getHomeScore();
        batch.to(home.getId(), EVERYONE, away.getName() + "전 결과가 " + homeView + toward(homeView) + " 확정됐어요");
        batch.to(away.getId(), EVERYONE, home.getName() + "전 결과가 " + awayView + toward(awayView) + " 확정됐어요");
        batch.save();
    }

    public void noShowReported(Game game, Team target, long actorId) {
        var reporter = opponentOf(game, target).getName();
        new Batch(NotificationType.NO_SHOW_REPORTED, gameLink(game), actorId, null)
                .to(target.getId(), MANAGERS, reporter + subject(reporter) + " 노쇼를 신고했어요. 72시간 안에 반박할 수 있어요")
                .save();
    }

    /** 주기 작업이 부른다. 이미 만들었으면 아무것도 하지 않는다(부르는 쪽이 경기 행을 잠근다). */
    public boolean gameEve(Game game) {
        var key = "game:" + game.getId() + ":eve";
        if (notifications.existsByDedupeKey(key)) {
            return false;
        }
        var prefix = "내일 " + NotificationText.time(game.getMatchAt()) + " " + game.getPost().getStadium().getName()
                + "에서 ";
        bothTeams(game, NotificationType.GAME_EVE, null, key, EVERYONE,
                (opponent) -> prefix + opponent.getName() + with(opponent.getName()) + " 경기해요");
        return true;
    }

    /** 주기 작업이 부른다. 팀마다 한 번만 만든다. */
    public boolean reviewDue(Game game, Team team) {
        var key = "game:" + game.getId() + ":review-due:" + team.getId();
        if (notifications.existsByDedupeKey(key)) {
            return false;
        }
        new Batch(NotificationType.REVIEW_DUE, gameLink(game), null, key)
                .to(team.getId(), MANAGERS, opponentOf(game, team).getName() + "전 평가가 내일 마감돼요")
                .save();
        return true;
    }

    private void bothTeams(Game game, NotificationType type, Long actorId, String key, List<TeamRole> roles,
            Function<Team, String> messageFor) {
        new Batch(type, gameLink(game), actorId, key)
                .to(game.getHomeTeam().getId(), roles, messageFor.apply(game.getAwayTeam()))
                .to(game.getAwayTeam().getId(), roles, messageFor.apply(game.getHomeTeam()))
                .save();
    }

    private static Team opponentOf(Game game, Team team) {
        return team.getId().equals(game.getHomeTeam().getId()) ? game.getAwayTeam() : game.getHomeTeam();
    }

    private static int scoreOf(Game game, Team team) {
        return team.getId().equals(game.getHomeTeam().getId()) ? game.getHomeScore() : game.getAwayScore();
    }

    private static String gameLink(Game game) {
        return "/games/" + game.getId();
    }

    private static String postLink(MatchPost post) {
        return "/posts/" + post.getId();
    }

    /** 한 사건의 알림 묶음. 팀을 더하는 순서대로 받는 사람을 모으고, 이미 받은 회원과 행동한 회원은 뺀다. */
    private final class Batch {

        private final NotificationType type;
        private final String link;
        private final Long actorId;
        private final String dedupeKey;
        private final Set<Long> seen = new LinkedHashSet<>();
        private final List<Notification> pending = new ArrayList<>();

        Batch(NotificationType type, String link, Long actorId, String dedupeKey) {
            this.type = type;
            this.link = link;
            this.actorId = actorId;
            this.dedupeKey = dedupeKey;
        }

        Batch to(long teamId, Collection<TeamRole> roles, String message) {
            var now = clock.instant();
            for (long memberId : teamMembers.findMemberIdsByTeamIdAndRoleIn(teamId, roles)) {
                if ((actorId != null && memberId == actorId) || !seen.add(memberId)) {
                    continue;
                }
                pending.add(new Notification(memberId, type, message, link, dedupeKey, now));
            }
            return this;
        }

        /** 저장하고, 커밋된 뒤 기기로 보내도록 알린다(푸시는 PushSender가 트랜잭션 밖에서 한다). */
        void save() {
            if (pending.isEmpty()) {
                return;
            }
            notifications.saveAll(pending);
            events.publishEvent(new NotificationsCreated(pending.stream()
                    .map(n -> new NotificationsCreated.Item(n.getMemberId(), n.getMessage(), n.getLink()))
                    .toList()));
        }
    }
}
