package com.kickoff.push;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(PushProperties.class)
public class PushConfig {

    private static final Logger log = LoggerFactory.getLogger(PushConfig.class);

    /** 키를 넣었는데 잘못됐으면 켜질 때 한 줄로 알린다(푸시는 꺼지고 나머지는 동작한다). */
    public PushConfig(PushProperties properties) {
        if (!properties.configured()) {
            log.info("VAPID 키가 없어 푸시를 끕니다.");
        } else if (properties.problem() != null) {
            log.error("푸시를 끕니다: {}", properties.problem());
        } else {
            log.info("푸시를 켭니다.");
        }
    }
}
