package com.kickoff.global.hello;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 배포와 연결 상태를 확인하는 API. */
@RestController
@RequestMapping("/api/v1/hello")
public class HelloController {

    @GetMapping
    public HelloResponse hello() {
        return new HelloResponse("hello");
    }

    public record HelloResponse(String message) {
    }
}
