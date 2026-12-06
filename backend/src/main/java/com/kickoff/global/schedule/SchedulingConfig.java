package com.kickoff.global.schedule;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** 주기 작업을 켠다. 테스트는 app.maintenance.enabled=false로 꺼서 작업이 저절로 돌지 않게 한다. */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "app.maintenance.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
