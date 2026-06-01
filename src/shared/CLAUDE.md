# shared/

레이어·도메인에 무관하게 어디서나 재사용되는 기반 코드.
**Slice 없음** — Segment 폴더만 사용한다.

**Segment 목록**
- `config/` — 물리·천문 상수 (`constants.js`)
- `lib/` — 순수 유틸리티 함수 (`astronomy.js` 등)
- `ui/` — 도메인 비의존 UI 원자 (Button, Slider 등 — 필요 시 추가)
- `api/` — 공통 API 클라이언트 (필요 시 추가)

**추가 기준**
- 특정 도메인(satellite, receiver 등)을 알면 → 해당 entity/feature로
- Three.js 등 렌더링 라이브러리에 의존하면 → widget으로
- 순수 함수이고 어디서나 쓰일 수 있으면 → 여기

**금지**
- 비즈니스 로직
- 특정 도메인에만 의미 있는 코드
