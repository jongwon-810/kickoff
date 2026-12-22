package com.kickoff.push.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/** 푸시 발송 스레드. 서버가 작아(t4g.micro) 최대 2개, 대기 500건, 넘치면 버리고 로그를 남긴다. */
@Configuration
@EnableAsync
public class PushAsyncConfig {

    public static final String EXECUTOR = "pushExecutor";
    private static final Logger log = LoggerFactory.getLogger(PushAsyncConfig.class);

    @Bean(EXECUTOR)
    ThreadPoolTaskExecutor pushExecutor() {
        var executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(500);
        executor.setThreadNamePrefix("push-");
        executor.setRejectedExecutionHandler((task, pool) -> log.warn("푸시 대기열이 가득 차 한 건을 버립니다."));
        return executor;
    }
}
