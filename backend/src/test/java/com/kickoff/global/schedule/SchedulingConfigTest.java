package com.kickoff.global.schedule;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.kickoff.game.repository.GameRepository;
import com.kickoff.game.service.GameService;
import com.kickoff.notification.service.NotificationJobs;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.post.service.PostExpiryService;
import com.kickoff.review.repository.ReviewRepository;
import java.time.Clock;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;
import org.springframework.scheduling.config.FixedDelayTask;

/** 운영 설정에서 주기 작업이 켜지고 간격이 기본 5분이며 설정으로 바꿀 수 있는지. DB 없이 설정만 본다. */
class SchedulingConfigTest {

    final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(SchedulingConfig.class)
            .withBean(GameRepository.class, () -> mock(GameRepository.class))
            .withBean(ReviewRepository.class, () -> mock(ReviewRepository.class))
            .withBean(GameService.class, () -> mock(GameService.class))
            .withBean(MatchPostRepository.class, () -> mock(MatchPostRepository.class))
            .withBean(PostExpiryService.class, () -> mock(PostExpiryService.class))
            .withBean(NotificationJobs.class, () -> mock(NotificationJobs.class))
            .withBean(Clock.class, Clock::systemUTC)
            .withBean(MaintenanceScheduler.class);

    private static Duration intervalOf(ScheduledAnnotationBeanPostProcessor processor) {
        var tasks = processor.getScheduledTasks();
        assertThat(tasks).hasSize(1);
        var task = tasks.iterator().next().getTask();
        assertThat(task).isInstanceOf(FixedDelayTask.class);
        return ((FixedDelayTask) task).getIntervalDuration();
    }

    @Test
    void 설정이_없으면_켜지고_간격은_5분이다() {
        runner.run(context -> {
            assertThat(context).hasSingleBean(ScheduledAnnotationBeanPostProcessor.class);
            assertThat(intervalOf(context.getBean(ScheduledAnnotationBeanPostProcessor.class)))
                    .isEqualTo(Duration.ofMinutes(5));
        });
    }

    @Test
    void 간격은_설정으로_바꿀_수_있다() {
        runner.withPropertyValues("app.maintenance.interval=PT30S").run(context ->
                assertThat(intervalOf(context.getBean(ScheduledAnnotationBeanPostProcessor.class)))
                        .isEqualTo(Duration.ofSeconds(30)));
    }

    @Test
    void enabled가_false면_켜지지_않는다() {
        runner.withPropertyValues("app.maintenance.enabled=false").run(context ->
                assertThat(context).doesNotHaveBean(ScheduledAnnotationBeanPostProcessor.class));
    }
}
