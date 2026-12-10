# CLAUDE.md — PinNote (`spot-curator`) 프로젝트 가이드

이 파일은 Claude Code가 `spot-curator` (PinNote — 세계 여행 · 뷰티 · 맛집 지도 앱) 작업을 이어받아 진행할 때 참고하는 프로젝트 규칙 및 인수인계 문서입니다.

> **작업 범위 주의**: 반드시 `/Users/minkicho/Desktop/codex/spot-curator` 폴더 안에서만 작업하세요. 상위 폴더의 다른 프로젝트(`structure_analysis/`, `foam-gui/`)는 절대 수정하지 마세요.

---

## 1. 프로젝트 개요 & 현재 상태

- **프로젝트 경로**: `/Users/minkicho/Desktop/codex/spot-curator`
- **GitHub 저장소**: `https://github.com/acaeroph/spot-curator` (브랜치: `main`)
- **목표**: 샤오홍슈(小红书)와 인스타그램에서 수집·정리한 글로벌 **뷰티(`beauty`) · 맛집/카페(`food`) · 세계 여행/포토스팟(`travel`)** 정보를 API 키 없이 지도 기반으로 탐색하고 코스(경로선)로 관리하는 반응형 웹 앱.
- **현재 데이터 현황 (`data/db.json`)**:
  - 총 **371개 스팟** / **12개 추천 코스**
  - **런던 350개** (뷰티 93 · 맛집 144 · 여행 113 — 이 중 25개는 로그인된 실제 샤오홍슈/인스타 2026 최신 실수집)
  - 그 외: 에든버러(3), 파리(4), 서울(3), 도쿄(3), 상하이(3), 방콕(3), 뉴욕(2)

---

## 2. 기술 스택 & 실행 명령어

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS v4, `lucide-react`
- **Map**: `leaflet` (API 키 불필요 — **Esri World Street Map** 기본, **OpenStreetMap**, **Esri Satellite** 3종 무료 전환 + 자체 픽셀 거리 기반 핀 클러스터링 구현)
- **Storage**: `data/db.json` (메모리 캐시 + `mtimeMs` 변경 자동 감지 + 원자적 파일 쓰기)

```bash
cd /Users/minkicho/Desktop/codex/spot-curator
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # tsc --noEmit
npm run build      # next build
```

---

## 3. 주요 파일 구조

| 경로 | 역할 |
|---|---|
| `data/db.json` | 스팟(`spots`) 및 코스(`courses`) 영구 저장소 (`mtimeMs` 감지로 파일 수정 시 서버 재시작 없이 즉시 반영) |
| `src/types/index.ts` | `Spot`, `Course`, `Category`, `SourcePlatform`, `IngestDraft` 타입 정의 |
| `src/lib/store.ts` | JSON 파일 기반 저장소 (`getSpots`, `addSpot`, `addSpotsBatch`, `updateSpotImage`, `deleteSpot`, `getCourses`, `addCourse`) |
| `src/lib/constants.ts` | 카테고리/출처 메타데이터 및 도시별 지도 줌/좌표 프리셋 (`CITY_COORDS`) |
| `src/lib/parser.ts` | API 키 없는 샤오홍슈/인스타 원문·링크 자동 정리 파서 및 도시 프리셋 (`CITY_PRESETS`) |
| `src/components/MapView.tsx` | Leaflet 지도, Esri/OSM/위성 전환, 픽셀 기반 핀 클러스터링, 코스 번호 핀 & 경로선(Polyline), 좌표 클릭 피커 |
| `src/components/SpotExplorer.tsx` | 메인 Split View, 도시 퀵 점프(개수 표시), 카테고리·출처·**동네별(`district`) 세부 필터**, 코스 생성 바 |
| `src/components/SpotDetailModal.tsx` | 스팟 상세 드로어, 에디토리얼 폴백 카드, **구글 지도/샤오홍슈/인스타 실제 사진 바로가기**, 직접 사진 URL 등록(`PATCH /api/spots`) |
| `src/components/IngestModal.tsx` | 단건 원문/링크 자동 정리 업로드 + 사전 정리 JSON 일괄 업로드 모달 |
| `src/app/api/spots/route.ts` | `GET`, `POST`(단건/배치), `PATCH`(사진 URL 수정), `DELETE` |
| `src/app/api/courses/route.ts` | `GET`, `POST`, `DELETE` |
| `src/app/api/ingest/route.ts` | `POST` URL 메타데이터 + 원문 텍스트 파싱 |

---

## 4. 데이터 추가 및 품질 규칙 (필수 준수)

### 4.1 저작권 안전한 사진 정책 (매우 중요)
- **절대 엉뚱한 공용 스톡 사진이나 다른 가게 사진을 억지로 매칭하지 마세요.**
- **유지/등록 허용 사진**:
  1. 실제 그 장소가 100% 확실한 **Wikipedia / Wikimedia Commons CC·퍼블릭 도메인 사진**
  2. 사용자가 직접 제공한 저작권 프리/본인 촬영 이미지 URL
- **실제 CC 사진이 없는 개별 카페·맛집·뷰티 매장**:
  - `imageUrl`을 반드시 빈 문자열 `""`로 두세요.
  - UI가 자동으로 저작권 0% **에디토리얼 컬러 카드**를 표시하고, 상세 화면에서 `구글 지도 / 샤오홍슈 / 인스타그램` 실제 사진 바로가기 버튼을 제공합니다.

### 4.2 데이터 수집 & 언어 규칙
- **샤오홍슈(小红书 / Rednote)**: 반드시 **중국어 키워드**로 검색 (예: `巴黎 美食 探店`, `东京 美妆 购物`). 단, 웹에서 연속 클릭 시 계정 보호 제한(`300011`)이 걸릴 수 있으므로 무리한 대량 자동 클릭을 피하세요.
- **인스타그램(Instagram)**: 반드시 **영어 키워드**로 검색 (예: `paris food`, `tokyo beauty shopping`, `london photo spots`).
- **원본 출처 기록**: 실제 게시물에서 수집한 경우 `sourceUrl`에 정확한 게시물 URL, `authorHandle`에 실제 작성자 핸들, `savedCount`에 실제 좋아요/저장 수를 기록하세요.

### 4.3 신규 도시 확장 시 체크리스트
1. `data/db.json`에 스팟(`id` 중복 금지, 정확한 `lat`/`lng`, `district`, `summary` 2~3줄, `highlights`, `tips`, `tags`) 및 추천 코스 추가
2. `src/lib/constants.ts`의 `CITY_COORDS`에 새 도시 중심 좌표와 줌 레벨 추가
3. `src/lib/parser.ts`의 `CITY_PRESETS`에 새 도시와 다국어 별칭(한국어/영어/중국어) 추가

### 4.4 `Spot` 스키마 예시
```json
{
  "id": "spot-uk-ig-example",
  "title": "장소 한글명 (English Name)",
  "subtitle": "한 줄 핵심 소개",
  "category": "beauty | food | travel",
  "source": "xiaohongshu | instagram",
  "sourceUrl": "https://www.instagram.com/p/...",
  "authorHandle": "@real_creator",
  "country": "영국",
  "city": "런던",
  "district": "소호",
  "address": "실제 주소",
  "lat": 51.5133,
  "lng": -0.1392,
  "summary": ["핵심 요약 1", "핵심 요약 2", "핵심 요약 3"],
  "highlights": ["추천 메뉴/아이템 1", "포인트 2"],
  "tips": "웨이팅, 예약, 방문 시간대 등 현지 꿀팁",
  "priceRange": "£15 ~ £30",
  "tags": ["태그1", "태그2", "태그3"],
  "imageUrl": "",
  "savedCount": 12000,
  "createdAt": "2026-12-10T14:00:00.000Z"
}
```

---

## 5. 커밋 & 푸시 전 검증

모든 코드·데이터 변경 후 아래 검증을 통과한 뒤 커밋·푸시하세요.
```bash
cd /Users/minkicho/Desktop/codex/spot-curator
npm run typecheck
npm run build
git status
git add <changed-files>
git commit -m "<clear message>"
git push origin main
```
