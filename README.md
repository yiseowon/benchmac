# BenchMac

Apple Silicon Mac에서 로컬 언어 모델을 실행할 때 필요한 메모리와 예상 속도를 계산하는 웹 도구입니다. Mac 기종과 통합 메모리, 모델, GGUF 양자화 방식, 컨텍스트 길이를 고르면 실행 가능 여부와 `llama.cpp` + Metal 기준 토큰 처리 속도 범위를 확인할 수 있습니다. Mac에서 직접 측정한 벤치마크도 조회할 수 있습니다.

![Mac 기종과 메모리, 모델, 양자화, 컨텍스트를 선택하는 BenchMac 계산기](docs/screenshots/benchmac-dashboard.jpg)

## 사용 방법

1. 계산기에서 Mac 기종과 메모리를 선택합니다. 기종을 바꾸면 선택 가능한 메모리 용량도 함께 바뀝니다.
2. 모델과 양자화 방식(Q4_K_M, Q5_K_M, Q6_K, Q8_0), 컨텍스트(4K~128K)를 고른 뒤 **확인**을 누릅니다. 모델 보드에서 이름이나 태그로 검색하고 **선택**을 누르면 해당 모델이 계산기에 입력됩니다.
3. 결과에서 필요한 메모리, 생성 속도, 프롬프트 처리 속도를 확인합니다. 메모리가 부족한 조합은 속도 대신 더 큰 메모리 구성이나 더 작은 모델을 안내합니다.

예를 들어 Mac mini M4 16GB에서 Qwen 2.5 1.5B, Q4_K_M, 8K 컨텍스트를 선택하면 필요한 메모리는 2.4GB, 예상 생성 속도는 78–105 tok/s, 예상 프롬프트 처리 속도는 920–1,380 tok/s입니다. 이 값은 계산기 모델의 출력입니다. 실제 실행 기록은 `/runs`에서 확인할 수 있습니다.

![Mac mini M4 16GB에서 Qwen 2.5 1.5B의 필요 메모리와 예상 속도를 계산한 결과](docs/screenshots/benchmac-check.jpg)

## 로컬에서 실행

웹 계산기와 기록 조회에는 Docker Compose 또는 Node.js와 PostgreSQL이 필요합니다. GGUF 모델 다운로드와 Metal 실측을 실행할 때는 Apple Silicon Mac, Python 3, `llama.cpp`가 추가로 필요합니다.

### Docker Compose

```bash
git clone https://github.com/yiseowon/benchmac.git
cd benchmac

bench_db_password=$(openssl rand -hex 32)
bench_ingest_token=$(openssl rand -hex 32)
cat > .env <<EOF
NODE_ENV=production
PORT=3000
LOCAL_PORT=3187
PUBLIC_URL=http://127.0.0.1:3187
DATABASE_URL=postgres://scopesane:${bench_db_password}@db:5432/scopesane
POSTGRES_PASSWORD=${bench_db_password}
BENCHMARK_INGEST_TOKEN=${bench_ingest_token}
BENCHMARK_INGEST_URL=http://127.0.0.1:3187/internal/benchmarks
EOF

docker compose up -d --build db app
curl --retry 12 --retry-connrefused --fail http://127.0.0.1:3187/healthz
```

브라우저에서 [한국어 계산기](http://127.0.0.1:3187/?lang=ko)에 접속합니다. 데이터베이스 테이블은 앱이 시작될 때 생성됩니다. 새 데이터베이스에서는 실측 목록이 비어 있고, 계산기는 바로 사용할 수 있습니다.

### 기존 PostgreSQL에 연결

Docker 이미지와 같은 Node.js 22 환경에서 `npm ci`를 실행합니다. 아래 예시는 로컬 PostgreSQL에 `benchmac` 데이터베이스를 이미 만들어 두고 현재 사용자로 접속할 수 있는 경우입니다. DB 연결 주소의 사용자, 암호, 포트는 실제 PostgreSQL 설정에 맞춥니다.

```bash
npm ci
npm test
bench_ingest_token="$(openssl rand -hex 32)"
PORT=3187 \
  PUBLIC_URL=http://127.0.0.1:3187 \
  DATABASE_URL="postgres://$(id -un)@127.0.0.1:5432/benchmac" \
  BENCHMARK_INGEST_TOKEN="$bench_ingest_token" \
  npm start
```

호스트 실행기를 통해 이 서버로 결과를 보내려면, 저장소 루트의 `.env`에 서버 시작에 사용한 것과 같은 `BENCHMARK_INGEST_TOKEN` 값과 `BENCHMARK_INGEST_URL=http://127.0.0.1:3187/internal/benchmarks`를 설정합니다. 실행기는 이 파일에서 두 값을 읽습니다.

## 계산 방식과 한계

카탈로그에는 출시된 M1~M5 Mac 40개 구성과 로컬 모델 23개가 있습니다. 각 Mac에 제공된 메모리 옵션, 칩의 메모리 대역폭과 GPU 코어 수, 냉각 계수, 모델의 파라미터 수와 토큰당 KV 캐시 크기가 계산에 들어갑니다. 데이터 출처는 [Apple Mac 비교 및 기술 사양](https://www.apple.com/mac/compare/)과 [Hugging Face GGUF 문서](https://huggingface.co/docs/hub/gguf)입니다.

| 항목 | 계산 방법 |
| --- | --- |
| 가중치 | 파라미터 수 × 양자화별 유효 비트 수 ÷ 8 × 1.05 |
| 실행 메모리 | 가중치 + 컨텍스트 토큰 수 × 토큰당 KV 캐시 크기 + 런타임 여유 1.2GB |
| 메모리 판정 | 통합 메모리의 20%를 macOS에 남깁니다. 그 안에서 2GB 이상 남으면 여유, 2GB 미만 남으면 주의, 가용량을 넘으면 부족으로 표시합니다. |
| 속도 | 메모리 대역폭, GPU 코어, 세대와 냉각 계수를 사용합니다. 생성은 기준값의 약 ±15%, 프롬프트 처리는 약 ±20% 범위를 표시합니다. |

속도 공식은 카탈로그와 고정 계수로 계산됩니다. 새 실측값은 기록에 추가되고, 계산기 수식은 그대로 유지됩니다. 실제 속도는 런타임, 양자화 파일, 메모리 압박, 백그라운드 앱에 따라 달라집니다. 모델별 최대 컨텍스트는 모델 보드에서 확인하세요. 계산기의 공통 컨텍스트 선택 범위는 그 모델의 한도를 넘는 입력도 받아들입니다.

## Metal 벤치마크

실측 실행기는 Mac 호스트의 `llama-bench`와 `llama-cli`를 호출합니다. Homebrew를 사용하는 Mac에서는 `brew install llama.cpp`로 설치할 수 있습니다. 첫 실행에서 Hugging Face의 GGUF 파일이 내려받아집니다. 실측 대상은 [벤치마크 목록](benchmarks/models.json)의 Qwen 2.5 0.5B, 1.5B, 3B Instruct Q4_K_M 세 모델입니다.

```bash
# 측정 후 work/bench-results/에 JSON 저장
python3 benchmarks/run.py qwen-2-5-0-5b-instruct

# 웹 서버에도 결과 등록
python3 benchmarks/run.py qwen-2-5-1-5b-instruct --publish

# 실행일 기준으로 목록을 순환하며 한 모델 측정 및 등록
python3 benchmarks/run.py --cycle --publish
```

`llama-bench`는 512토큰 프롬프트와 128토큰 생성을 각각 세 번 측정합니다. 실행기는 평균과 표준편차, 칩·메모리·OS 정보, 실제 모델 파일 크기를 JSON에 저장합니다. `llama-cli`로 간단한 덧셈 문제를 실행해 JSON 형식 준수와 정답 여부도 기록합니다. 수치 비교 시 모델, 양자화, 하드웨어와 실행 환경을 함께 확인하세요.

## 구조

| 구성 | 역할 |
| --- | --- |
| [`src/server.js`](src/server.js), [`src/public`](src/public) | Express가 HTML을 서버에서 렌더링합니다. 브라우저 JavaScript는 기종별 메모리 선택과 모델 검색을 처리합니다. |
| [`src/catalog.js`](src/catalog.js), [`src/core.js`](src/core.js) | Mac, 모델, 양자화 메타데이터와 메모리·속도 계산을 관리합니다. |
| [`src/db.js`](src/db.js) | PostgreSQL 테이블과 인덱스를 초기화하고 모델·칩·메모리 조합별 최신 실측값을 조회합니다. |
| [`benchmarks/run.py`](benchmarks/run.py) | Mac에서 모델을 로드해 벤치마크를 실행하고 로컬 JSON을 작성합니다. |
| [`src/growth.js`](src/growth.js) | 자격 증명이 설정된 경우 Bluesky 또는 Mastodon 공식 API로 아직 게시하지 않은 실측 결과를 알립니다. |

계산기와 실측 조회는 공개 웹 앱에서 처리합니다. 모델 다운로드와 Metal 실행은 Mac 호스트에서 이루어집니다. 실측 등록 API는 Bearer 토큰과 요청 빈도 제한을 적용하고, Zod 스키마로 입력을 검증한 뒤 매개변수화된 SQL로 저장합니다. 동일한 실행 ID를 다시 보내도 중복 행이 생기지 않습니다.

| 경로 | 용도 |
| --- | --- |
| `GET /`, `GET /check`, `GET /method` | 계산기, 예측 결과, 계산 방식. `lang=ko`를 붙이면 한국어로 표시됩니다. |
| `GET /runs`, `GET /models/:slug` | 실측 목록과 모델별 상세 기록 |
| `GET /api/runs` | 최근 실측 데이터의 JSON 요약 |
| `POST /internal/benchmarks` | Mac 호스트에서 실행 결과 등록 |
| `GET /healthz` | 웹 프로세스와 데이터베이스 연결 확인 |

## Mac 호스트에 배포

[`scripts/setup-mac.sh`](scripts/setup-mac.sh)는 Homebrew, Docker Desktop, llama.cpp를 확인하고 `.env`를 생성합니다. `PUBLIC_URL`을 실제 공개 주소 또는 로컬 미리보기 주소로 바꾼 후 다시 실행하면 Compose 서비스와 첫 실측을 시작합니다. Docker Desktop을 처음 설치하는 경우에는 초기 설정을 완료한 후 스크립트를 다시 실행합니다.

```bash
bash scripts/setup-mac.sh
bash scripts/install-schedule.sh
```

스케줄 스크립트는 로그인한 macOS 사용자의 LaunchAgent에 매일 03:15에 실행되는 측정을 등록합니다. 실행 로그는 `work/logs/`에 남습니다. 외부 HTTPS 주소가 필요하면 Cloudflare Tunnel의 원본을 `http://app:3000`으로 지정하고 `.env`에 `CLOUDFLARE_TUNNEL_TOKEN`을 설정한 후 `bash scripts/setup-tunnel.sh`를 실행합니다. Compose는 공개 웹 포트를 Mac의 `127.0.0.1`에 바인딩합니다.

```bash
docker compose ps
docker compose logs --tail=100 app
docker compose exec -T db pg_dump -U scopesane scopesane > backup.sql
docker compose up -d --build db app
docker compose down
```
