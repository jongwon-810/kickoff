# PR N-3 푸시 알림

- 브랜치: `feat/n3-push`
- 설계서: [알림 기능 설계](../superpowers/specs/2026-12-22-notification-design.md) 2장·6.3·7.2·8장, 계획서: [N-3 구현 계획](../superpowers/plans/2026-12-22-n3-push.md)
- N-2가 저장하는 알림을 **앱이 닫혀 있어도 그 회원의 기기로 푸시**합니다. 내 정보의 "알림" 칸에서 기기마다 켜고 끕니다.
- 마이그레이션 `V16__create_push_subscription.sql` 하나가 추가됩니다. **새 라이브러리는 없습니다**(백엔드·프론트 모두).
- 서버에 VAPID 키가 없으면 푸시만 꺼지고 나머지는 그대로 동작합니다. 키를 넣는 일은 종원이 합니다(아래).
- 커밋과 푸시는 종원이 직접 합니다.

## 무엇이 바뀌나

- **보내기(`PushSender`)**
  - 알림을 저장한 트랜잭션이 **커밋된 뒤, 별도 스레드**(최대 2개, 대기 500건)에서 보냅니다. 푸시 서버가 느리거나 실패해도 신청·수락 같은 원래 동작은 이미 끝나 있습니다. 원래 동작이 되돌려지면 보내지 않습니다.
  - 받는 회원의 기기(구독)마다 보냅니다. 한 사람이 폰과 PC 둘 다 켜 두면 둘 다 받습니다.
  - 푸시 서버가 404·410(구독이 사라짐)을 주면 그 구독을 지웁니다. 다른 실패는 로그만 남기고 다시 보내지 않습니다(알림 목록에는 남아 있음).
  - 내용: 제목 "킥오프", 본문은 알림 문구, 누르면 알림의 화면으로 갑니다(N-1 서비스 워커가 처리).
- **암호화·서명(`push/crypto`)**: 웹 푸시 표준(RFC 8291 본문 암호화, RFC 8292 VAPID 서명)을 JDK만으로 구현했습니다. RFC에 실린 시험값과 결과가 바이트까지 같은 것을 테스트로 고정했습니다.
- **구독(`push_subscription`)**
  - `POST /api/v1/push/subscriptions`: 이 기기 구독 저장. 같은 기기(endpoint)로 다시 저장하면 지금 로그인한 회원으로 바꿉니다.
  - `POST /api/v1/push/subscriptions/remove`: 끄기. 내 구독만 지웁니다.
  - `GET /api/v1/push/public-key`: VAPID 공개 키(로그인 없이). 서버에 키가 없으면 `null`.
  - **로그아웃**할 때 화면이 이 기기의 endpoint를 함께 보내 서버에서 구독을 지우고, 기기 구독도 풉니다. 같은 폰에서 다른 계정으로 바꿔도 앞 사람 알림이 오지 않습니다.
  - **로그인**할 때 이 기기가 푸시를 받던 중이면 구독을 지금 계정으로 옮깁니다. 로그아웃 없이 세션만 끝난(14일 만료 등) 폰에 다른 사람이 로그인해도 앞 사람 알림이 오지 않습니다.
  - endpoint는 **애플·구글·모질라·윈도우 푸시 서버의 https 주소만** 받습니다(서버가 그 주소로 요청을 보내므로, 아무 주소나 받으면 서버를 악용할 수 있음).
- **내 정보의 "알림" 칸**(설계서 6.3)

  | 기기 상태 | 보이는 것 |
  |---|---|
  | 아이폰, 홈 화면 추가 전 | N-1 설치 안내 |
  | 켤 수 있음 | [알림 받기] → 브라우저 허용 창 → 저장 |
  | 받는 중 | "이 기기에서 알림을 받고 있어요" + [끄기] |
  | 브라우저에서 거부함 | "브라우저 설정에서 알림을 허용해 주세요" |
  | 지원 안 하는 브라우저 | "이 브라우저는 알림을 지원하지 않아요. 알림 목록에서 확인해 주세요" |
  | 서버에 키 없음 | "지금은 알림을 켤 수 없어요. 알림 목록에서 확인해 주세요" |

- **열린 화면 갱신**: 앱을 열어 둔 채 푸시가 오면 서비스 워커가 화면에 알려 종 배지를 바로 다시 셉니다(설계서 6.2).
- **설정**: `application.yml`의 `app.push.*`, `infra/compose.prod.yaml`에 `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`(없어도 서버는 뜸). 키가 잘못 들어가면(읽을 수 없음, 두 키의 짝이 다름, subject가 `mailto:`·`https:`가 아님) 푸시를 끄고 서버가 켜질 때 `푸시를 끕니다: …` 한 줄을 남깁니다. 제대로 들어가면 `푸시를 켭니다.`가 남습니다.

## 읽는 순서

| 순서 | 파일 | 볼 것 |
|---|---|---|
| 1 | `push/crypto/EcKeys.java`, `WebPushEncryption.java`, `VapidSigner.java` | 키 읽기, 본문 암호화, 서명 |
| 2 | `V16__create_push_subscription.sql`, `push/domain`, `push/repository`, `push/PushProperties.java` | 테이블, 설정 |
| 3 | `push/service/PushSubscriptionService.java`, `push/controller/PushController.java`, `member/service/AuthService.java`(logout) | 저장·끄기·로그아웃, 허용 주소 |
| 4 | `notification/service/Notifier.java`(`Batch.save`), `push/service/PushSender.java`, `PushAsyncConfig.java`, `HttpPushClient.java` | 커밋 뒤 비동기 발송 |
| 5 | `frontend/src/pwa/push.ts`, `api/push.ts`, `components/InstallGuide.tsx`(`NotificationSection`), `api/auth.ts`(useLogout) | 기기 상태, 켜기·끄기, 로그아웃 |
| 6 | `frontend/public/sw.js`, `src/pwa/listenForPush.ts`, `src/main.tsx` | 열린 화면 갱신 |
| 7 | 테스트: `push/WebPushEncryptionTest`, `VapidSignerTest`, `request/PushSubscriptionApiTest`, `PushSendTest`(`PushTestSupport`), 프론트 `pwa/*.test.ts`, `InstallGuide.test.tsx`, `MePage.test.tsx` | |

## 문제 → 선택지 → 결정

| 문제 | 선택지 | 결정 |
|---|---|---|
| 푸시 라이브러리 | `nl.martijndwars:web-push` / JDK로 직접 | **JDK로 직접**. 그 라이브러리는 2021년 이후 새 버전이 없고 BouncyCastle·Apache 비동기 HTTP를 끌고 옵니다. 규격이 작고 RFC 시험값이 있어 맞는지 고정할 수 있습니다 |
| 언제 보낼까 | 요청 안에서 / 커밋 뒤 다른 스레드 | **커밋 뒤 다른 스레드**(`@TransactionalEventListener` + `@Async`). 설계서 7.2대로 원래 동작을 붙잡지 않습니다 |
| 임의 주소 저장 | 다 받기 / 푸시 서비스만 | **푸시 서비스만**. 서버 안쪽 주소(예: `169.254.169.254`)로 요청을 보내게 만드는 것을 막습니다 |
| 로그아웃 때 구독 지우기 | 끄기 API를 먼저 부르기 / 로그아웃 요청에 endpoint 실어 보내기 | **로그아웃에 실어 보내기**. Access 토큰이 만료돼도 지워집니다 |
| 서버에 키가 없을 때 화면 | "지원 안 함"과 같은 문구 / 따로 | **따로**("지금은 알림을 켤 수 없어요…"). 브라우저 탓이 아닌데 브라우저 탓처럼 보이지 않게 |

## 확인한 것

- 백엔드 `./gradlew test` 728개 중 727개 통과. `SignupTest.동시에_가입하면_한_명만_성공한다` 1개가 MySQL 교착(Deadlock)으로 한 번 실패했고, 그 테스트만 세 번 다시 돌리면 모두 통과했습니다. 가입 코드는 이 PR에서 바꾸지 않았습니다(동시 가입 테스트가 가끔 흔들리는 것으로 보임). 그중 푸시 관련:
  - RFC 8291 시험 벡터와 같은 결과
  - 신청하면 글 팀장 기기로 푸시가 가고, 기기 키로 풀면 문구·링크가 맞음
  - 푸시가 실패해도 신청은 201
  - 푸시 서버가 3초 멈춰도 신청 응답은 1초 안에 옴
  - 원래 동작을 되돌리면 푸시 없음
  - 410이면 구독 삭제, 500이면 남김
  - 여러 기기에 다 보냄
- 프론트 `npx vitest run` 49개 파일 624개 통과, `npm run lint` 경고 0, `npm run build` 통과.
- 로컬에서 배포 빌드(`npm run preview`)와 테스트용 키를 넣은 백엔드로 열어 봤습니다.
  - 공개 키가 내려오고, V16이 적용됩니다.
  - 내 정보 "알림" 칸이 기기 상태에 맞게 바뀝니다. 앱 안 브라우저 창은 알림 권한이 막혀 있어 "브라우저 설정에서 알림을 허용해 주세요"가 보였습니다.
  - 로그아웃이 정상입니다.
  - **실제 푸시가 폰에 뜨는 것은 이 창에서 볼 수 없어서**, 배포 뒤 종원 아이폰으로 확인합니다(아래).

- 마지막에 리뷰어 한 명이 전체를 읽었고, 지적된 것 중 두 가지(로그아웃 없이 세션이 끝난 폰에서 다른 계정이 로그인하면 앞 사람 알림이 오는 문제, VAPID 키를 잘못 넣으면 아무 표시 없이 푸시가 안 가는 문제)를 테스트를 먼저 쓰고 고쳤습니다.

## 배포 전후 종원이 할 일

1. 아무 PC에서 키를 만듭니다: `npx web-push generate-vapid-keys`. 공개 키와 개인 키가 나옵니다.
2. EC2의 `~/kickoff/infra/.env`에 세 줄을 넣습니다. **개인 키는 어디에도 붙여 넣지 마세요**(채팅, 저장소 포함).
   ```
   VAPID_PUBLIC_KEY=<공개 키>
   VAPID_PRIVATE_KEY=<개인 키>
   VAPID_SUBJECT=mailto:<연락받을 이메일>
   ```
3. 머지 뒤 main의 이미지 빌드가 끝나면 EC2에서 `cd ~/kickoff/infra && git pull && docker compose -f compose.prod.yaml pull app && docker compose -f compose.prod.yaml up -d`로 다시 띄우고(`git pull`이 있어야 바뀐 `compose.prod.yaml`이 VAPID 값을 앱에 넘깁니다), 로그에 Flyway `V16` 적용과 `푸시를 켭니다.`가 보이는지 봅니다. `푸시를 끕니다: …`가 보이면 그 이유대로 `.env`를 고칩니다.
4. 브라우저로 `https://kickoff-bay.vercel.app/api/v1/push/public-key`를 열어 `publicKey`가 `null`이 아닌지 봅니다.
5. 아이폰: 홈 화면에 추가한 킥오프를 열고 → 내 정보 → [알림 받기] → 허용.
6. 앱을 완전히 닫고, 다른 계정(PC)으로 종원 팀 글에 신청합니다 → 아이폰에 "킥오프" 푸시가 뜨고, 누르면 신청 목록이 열립니다.
7. (선택) 아이폰에서 로그아웃한 뒤 다시 신청해 보면 푸시가 오지 않습니다.

## 확인해 주세요

- "알림 받기" 버튼은 노란 버튼입니다. 받는 중일 때는 문구 옆에 작은 [끄기]가 있습니다.
- 서버에 키가 없을 때 문구("지금은 알림을 켤 수 없어요. 알림 목록에서 확인해 주세요")는 설계서에 없던 것이라 제가 정했습니다.

## 제안 커밋 메시지

```
feat: 푸시 알림(커밋 뒤 비동기 발송, 기기별 알림 받기·끄기, 로그아웃 시 구독 삭제)
```
