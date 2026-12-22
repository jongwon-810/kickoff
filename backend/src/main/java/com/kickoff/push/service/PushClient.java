package com.kickoff.push.service;

import java.io.IOException;
import java.net.URI;
import java.util.Map;

/** 푸시 서비스로 암호화한 본문을 보낸다. HTTP 상태를 돌려준다(시험에서는 가짜로 바꾼다). */
public interface PushClient {

    int post(URI endpoint, Map<String, String> headers, byte[] body) throws IOException, InterruptedException;
}
