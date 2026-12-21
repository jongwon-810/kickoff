# PR 12-2 배포 화면을 EC2 백엔드로 연결

- 브랜치: `feat/12-2-vercel-ec2`
- 커밋 메시지: `feat: 배포 화면의 /api를 AWS EC2 백엔드로 연결`

Vercel 배포 화면의 `/api` 요청을 Railway 대신 EC2 운영 서버(`https://kickoff-api.duckdns.org`)로 넘깁니다. 서버 준비는 PR 12(`docs/pr/12-aws-ec2.md`)에서 끝났습니다.

## 읽는 순서
1. `frontend/vercel.json`: `/api` 넘김 주소 한 줄
2. `README.md`, `backend/Dockerfile`, `backend/src/main/resources/application.yml`: Railway를 가리키던 설명과 주석
3. `docs/superpowers/specs/2026-11-27-match-service-design.md` 6.8: 변경 기록

## 문제
Railway의 체험 기간이 끝나 백엔드, MySQL, Redis가 모두 멈췄습니다. 2026-12-21에 Railway 백엔드 주소의 `/api/v1/hello`를 호출하자 `404 Application not found`가 나왔습니다. 그래서 배포 화면은 로그인, 목록 등 API가 전부 동작하지 않았습니다.

## 선택지 → 결정
| 선택지 | 판단 |
|---|---|
| Railway Hobby($5)를 결제해 MySQL을 켜고 덤프를 떠서 EC2로 옮김 | Railway 데이터는 개발하며 만든 테스트 데이터라 옮길 이유가 없음 |
| **데이터 없이 바로 EC2로 전환 (선택)** | 비용 0원. EC2 DB에는 Flyway가 넣은 스키마와 공공 구장 시드가 이미 있음 |

12에서 계획했던 덤프 옮기기는 하지 않습니다. 회원, 팀, 모집글, 경기는 빈 상태에서 다시 시작합니다.

## 이 PR이 하는 것
- `vercel.json`: `/api/:path*` → `https://kickoff-api.duckdns.org/api/:path*`. 브라우저에는 계속 Vercel 주소만 보여서 Refresh 쿠키(같은 출처)는 그대로 동작합니다.
- Railway를 가리키던 README 설명, Dockerfile·`application.yml` 주석을 운영 서버 기준으로 고쳤습니다. 코드 동작은 바뀌지 않습니다.

## 확인 결과 (2026-12-21, EC2에 직접 요청)
| 확인 | 결과 |
|---|---|
| Railway `/api/v1/hello` | 404 `Application not found` (멈춤) |
| EC2 `POST /auth/signup` | 성공(회원 id 1 생성) |
| EC2 `POST /auth/login` | 200. 쿠키 `refresh_token; Path=/api/v1/auth; Secure; HttpOnly; SameSite=Lax` |
| EC2 `GET /members/me` (Access 토큰) | 200 |
| EC2 `POST /auth/reissue` (쿠키) | 200 |
| EC2 구장 검색(`keyword`, `radius=10000`) | 시드 구장이 나옴(서울시청 10km 안 18곳) |

확인에 만든 계정은 `verify-12-2@example.com`이고 운영 DB에 남아 있습니다.

### PR 미리보기에서 (Vercel → EC2)
미리보기 배포도 이 `vercel.json`을 씁니다. 미리보기에는 Vercel 로그인 보호가 걸려 있어 Vercel에 로그인한 브라우저로 확인했습니다.

| 확인 | 결과 |
|---|---|
| `/api/v1/hello` | 200. 첫 요청 약 1.5초(연결 수립) |
| 구장 검색 | 200, 18곳. 이어진 요청 약 0.2초 |
| 쿠키 없이 `POST /auth/reissue` | 401 |
| 화면에서 가입 → 로그인 → 새로고침(종원) | 새로고침 후에도 로그인 유지 |

처음 올린 커밋에는 `vercel.json`이 빠져 있어 미리보기가 여전히 Railway(404 `Application not found`)로 갔습니다. 두 번째 커밋에서 고쳤습니다.

## 머지 후 확인할 것
- 운영 주소에서 같은 흐름을 확인하고, 화면 응답 속도(Vercel → 시드니)를 봅니다.

## 남은 일
- **Railway 정리(종원)**: 서비스 세 개와 볼륨을 지우고 프로젝트를 삭제합니다. 체험이 끝난 상태라 요금은 나가지 않습니다. 대시보드의 적용하지 않은 변경(`Apply 1 change`)은 배포하지 않습니다.
- **EC2 MySQL 백업**: 정기 `mysqldump` 방법은 아직 없습니다. 무료 플랜이 끝나기 전(2027-06-15)에는 반드시 백업해 내려받습니다.
- **배포 자동화**: 지금은 서버에서 `git pull`과 `docker compose pull/up`을 직접 실행합니다.
