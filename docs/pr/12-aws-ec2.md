# PR 12 백엔드를 Railway에서 AWS EC2로 옮기기

- 브랜치: `feat/12-aws-ec2`
- 커밋 메시지: `feat: AWS EC2 운영 서버용 compose·Nginx 설정과 ARM 이미지 빌드 추가`

백엔드, MySQL, Redis를 Railway에서 AWS EC2 한 대로 옮기기 위한 준비입니다. 프론트는 Vercel에 그대로 둡니다. 이 PR은 저장소 파일과 서버 준비까지 다루고, **Railway 데이터 옮기기와 `vercel.json` 주소 바꾸기는 다음 PR(12-2)**에서 합니다. 그 전까지 서비스는 계속 Railway에서 돌아갑니다.

## 읽는 순서
1. `infra/compose.prod.yaml`: 서버에서 띄울 컨테이너 세 개(app, mysql, redis)와 1GB 메모리에 맞춘 값
2. `infra/.env.prod.example`: 서버에만 두는 비밀 값 목록
3. `infra/nginx/kickoff.conf`: 서버에 직접 설치한 Nginx가 `/api`만 백엔드로 넘김
4. `.github/workflows/backend-ci.yml`: 테스트를 통과한 main 커밋을 ARM 이미지로 만들어 GHCR에 올리는 `image` 작업

## 왜 옮기나
- 채팅을 웹소켓으로 만들려면 브라우저가 백엔드에 직접 붙어야 하는데, 그러려면 도메인과 HTTPS를 직접 다룰 수 있어야 합니다.
- AWS를 직접 운영해 보는 경험이 필요합니다. 처음 설계(서비스 설계 3장)도 EC2였고, Railway는 빨리 배포하려고 고른 임시 선택이었습니다(PR 03-1).

## 선택지 → 결정
| 결정 | 고른 것 | 고르지 않은 것과 이유 |
|---|---|---|
| 계정 | AWS 무료 플랜(크레딧 $100, 2027-06-15까지) | 유료 플랜: 크레딧을 넘는 사용량이 카드로 나감 |
| 리전 | 시드니(ap-southeast-2) | 서울: 무료 플랜은 처음 배정된 리전만 쓸 수 있음. 요청마다 약 0.15초 늦어짐 |
| 구성 | EC2 한 대에 app, MySQL, Redis를 도커로 | RDS + ElastiCache: 크레딧이 몇 달 만에 바닥남. EC2 두 대 + ALB: 사용자 수에 비해 과함 |
| 인스턴스 | t4g.micro(ARM, 2 vCPU, 1GB) + 스왑 2GB | t3.micro(x86): 같은 사양에 약 20% 비쌈. t3/t4g.small: 크레딧이 183일을 못 버팀 |
| 이미지 빌드 | GitHub Actions의 ARM 러너(`ubuntu-24.04-arm`) | 서버에서 빌드: 1GB로는 Gradle이 모자람. x86 러너 + QEMU: 매우 느림(콕찔러보기에서 7분 넘게 걸림) |
| 이미지 저장소 | GHCR(`ghcr.io/jongwon-810/kickoff-backend`) | ECR: IAM·OIDC 설정이 더 필요함 |
| HTTPS | 서버에 설치한 Nginx + certbot(Let's Encrypt) | Nginx 컨테이너: 첫 인증서 발급과 갱신 처리가 번거로움 |
| 도메인 | DuckDNS(무료) | 구입한 도메인: 나중에 바꿔도 Nginx `server_name`, 인증서, `vercel.json`만 고치면 됨 |

## 이 PR이 하는 것
- **`compose.prod.yaml`**
  - app은 `127.0.0.1:8080`에만 열고, MySQL과 Redis는 포트를 열지 않습니다. 밖에서는 Nginx를 거쳐야만 들어옵니다.
  - 메모리: app `mem_limit 512m`(힙은 Dockerfile의 `MaxRAMPercentage=70`로 약 360MB), MySQL `performance_schema` 끄기와 버퍼 풀 128MB, Redis `maxmemory 64mb`.
  - Redis는 `appendonly yes`라 재시작해도 Refresh 토큰이 남습니다. 가득 차면 지우지 않고 쓰기를 거절합니다(`noeviction`). 로그인이 조용히 풀리는 것보다 에러로 드러나는 편이 낫기 때문입니다.
  - `.env`에 값이 빠지면 `${VAR:?…}`로 시작 전에 멈춥니다.
  - Swagger는 끕니다.
- **Nginx**: `/api/`만 백엔드로 넘기고 나머지는 404입니다. 웹소켓 경로는 채팅 PR에서 추가합니다.
- **CI `image` 작업**: `build`(테스트)가 통과한 main push에서만 실행되고, `latest`와 커밋 SHA 두 태그로 올립니다. 문제가 생기면 `APP_TAG=<SHA>`로 이전 이미지를 띄울 수 있습니다. Dockerfile은 바꾸지 않았습니다.

## 서버에서 할 일 (순서대로)
서버 접속: `ssh -i "$env:USERPROFILE\.ssh\kickoff-key.pem" ubuntu@52.65.143.52`

**0. 이미 한 것 (2026-12-15)**: EC2 생성, 탄력적 IP `52.65.143.52`, 스왑 2GB(`swappiness=10`), `docker.io`·`docker-compose-v2` 설치, `ubuntu` 사용자를 docker 그룹에 추가.

**1. DuckDNS**: duckdns.org에 로그인 → 서브도메인 `kickoff-api` 만들기 → current ip에 `52.65.143.52` 입력 → update ip. **완료(2026-12-15)**: `kickoff-api.duckdns.org` → `52.65.143.52` 확인.

**2. 이미지 올리기**: 이 PR을 main에 머지하면 Actions의 `backend-ci` → `image` 작업이 이미지를 올립니다. 처음 한 번은 GitHub 프로필 → Packages → `kickoff-backend` → Package settings → **Change visibility → Public**으로 바꿉니다. 이미지에는 비밀 값이 없고, 공개해야 서버가 로그인 없이 받을 수 있습니다.

**3. 컨테이너 띄우기**
```bash
git clone https://github.com/jongwon-810/kickoff.git ~/kickoff
cd ~/kickoff/infra
cp .env.prod.example .env && chmod 600 .env
openssl rand -base64 48   # 세 번 실행해 DB_PASSWORD, MYSQL_ROOT_PASSWORD, JWT_SECRET에 하나씩
nano .env
docker compose -f compose.prod.yaml pull
docker compose -f compose.prod.yaml up -d
docker compose -f compose.prod.yaml logs -f app   # "Started KickoffApplication"이 보이면 Ctrl+C
curl -s localhost:8080/api/v1/hello
```
이때는 빈 DB라 Flyway가 스키마와 공공 구장 시드만 넣습니다. Railway 데이터는 12-2에서 옮깁니다.

**4. Nginx와 HTTPS**
```bash
sudo apt-get install -y nginx certbot python3-certbot-nginx
sudo cp ~/kickoff/infra/nginx/kickoff.conf /etc/nginx/sites-available/kickoff
sudo ln -s /etc/nginx/sites-available/kickoff /etc/nginx/sites-enabled/kickoff
sudo rm /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
curl -s http://kickoff-api.duckdns.org/api/v1/hello
sudo certbot --nginx -d kickoff-api.duckdns.org      # 이메일 입력, 약관 동의, HTTP→HTTPS 이동 선택
curl -s https://kickoff-api.duckdns.org/api/v1/hello
sudo certbot renew --dry-run          # 자동 갱신 확인
```

**배포(이후 매번)**: `cd ~/kickoff/infra && git pull && docker compose -f compose.prod.yaml pull app && docker compose -f compose.prod.yaml up -d`

## 확인 결과
| 확인 | 결과 |
|---|---|
| 서버 접속, Ubuntu 24.04.5 aarch64 | 됨 |
| `docker version`, `docker compose version` | 29.1.3, 2.40.3 |
| `free -h` | 메모리 904Mi, 스왑 2.0Gi |
| 나머지(이미지 빌드, compose 실행, HTTPS) | 아직. 위 1~4단계를 하면서 채웁니다 |

## 아직 확인하지 못한 것
- **ARM 러너와 GHCR 첫 push**: Actions에서 처음 돌려 봐야 압니다. GHCR 패키지가 저장소와 연결되는지, 기본 공개 범위가 무엇인지도 그때 확인합니다.
- **1GB에서 세 컨테이너의 실제 메모리**: 띄운 뒤 `docker stats`로 확인합니다. 스왑을 계속 쓰면 `mem_limit`이나 MySQL 값을 조정합니다.
- **Vercel → 시드니 응답 시간**: 12-2에서 `vercel.json`을 바꾼 뒤 잽니다.

## 다음 단계 (12-2)
Railway MySQL을 `mysqldump`로 떠서(잠깐 TCP Proxy 켜기) EC2 MySQL에 넣고, `vercel.json`의 `/api` 주소를 `https://kickoff-api.duckdns.org`으로 바꿉니다. 며칠 지켜본 뒤 Railway를 끕니다. Redis는 옮기지 않으므로 그때 한 번 모두 다시 로그인해야 합니다.
