# BenchMac

BenchMac은 누군가 오후 시간을 통째로 낭비하기 전에 값비싼 질문 하나에 답해 줍니다. “이 로컬 AI 모델이 내 Mac에서 제대로 실행될까?” 출시된 Apple Silicon Mac과 실제 메모리 구성, LLM, 양자화 방식, 컨텍스트 크기를 선택하면 메모리 적합 여부와 현실적인 `llama.cpp` 실행 속도 범위를 보여줍니다. 무료 모델 페이지는 명확하게 표시된 하드웨어·클라우드 제휴 링크, 트래픽 요건 충족 후 게재되는 절제된 광고, 벤치마크 후원을 통해 수익을 창출합니다.

## 실제 데이터를 반영하는 항목

- 카탈로그에는 출시된 M1~M5 Mac 구성 40종과 인기 로컬 모델 23종이 포함되어 있습니다.
- 메모리 계산에는 모델 가중치, KV 캐시, 런타임 오버헤드, macOS용 20% 여유 공간을 반영합니다.
- 속도는 칩의 메모리 대역폭, GPU 코어 수, 냉각 방식을 기준으로 계산하며, 반복 수행한 `llama.cpp` Metal 벤치마크로 보정합니다.
- 공개 Docker 앱은 저장된 결과만 읽을 수 있습니다. 벤치마크를 시작하거나 모델을 내려받을 수는 없습니다.
- 서명 및 속도 제한이 적용된 수집 엔드포인트는 엄격한 스키마를 통과한 데이터만 받고 매개변수화된 SQL로 기록합니다.

Mac 이름과 출시된 메모리 구성은 [Apple의 Mac 비교 페이지](https://www.apple.com/mac/compare/)와 기술 사양 페이지를 기준으로 관리합니다. GGUF 모델 메타데이터는 [Hugging Face GGUF 형식 문서](https://huggingface.co/docs/hub/gguf)를 따릅니다.

## Mac 최초 설정

```bash
chmod +x scripts/*.sh
./scripts/setup-mac.sh
```

처음 실행하면 `.env` 파일이 생성됩니다. `PUBLIC_URL`을 설정하고 스크립트를 다시 실행한 다음, 일일 벤치마크를 설치합니다.

```bash
./scripts/install-schedule.sh
```

로컬 미리보기: `http://127.0.0.1:3187`

## 공유기 설정 없이 HTTPS 사용하기

Cloudflare Tunnel을 생성하고 공개 호스트 이름이 `http://app:3000`을 가리키도록 설정한 뒤, 발급된 터널 토큰을 `.env`에 입력합니다. 그다음 아래 명령을 실행합니다.

```bash
./scripts/setup-tunnel.sh
```

원본 포트는 계속 `127.0.0.1`에만 바인딩되며, 외부로 나가는 Cloudflare 연결만 공개됩니다.

## 벤치마크 직접 실행하기

```bash
python3 benchmarks/run.py qwen-2-5-1-5b-instruct --publish
python3 benchmarks/run.py --cycle --publish
```

호스트 실행기는 `benchmarks/models.json`에 등록된 모델만 허용합니다.

## 운영 명령어

```bash
docker compose ps
docker compose logs --tail=100 app growth tunnel
docker compose exec db pg_dump -U scopesane scopesane > backup.sql
docker compose pull && docker compose up -d --build
```

Bluesky와 Mastodon 배포 기능은 공식 API 인증 정보가 없으면 작동하지 않습니다. 워커는 새로 측정된 결과만 게시하며, 커뮤니티를 스크래핑하거나 사용자를 사칭하지 않습니다.
