package com.kickoff.global.time;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** 시각을 주입받는 코드가 쓰는 시계. 테스트는 이 빈을 고정 가능한 시계로 바꿔 24시간·72시간 규칙을 기다리지 않고 확인한다. */
@Configuration
public class ClockConfig {

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }
}
