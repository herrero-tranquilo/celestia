# app/

앱 전역 진입점과 설정. **Slice 없음** — Segment만 사용한다.

**여기에 두는 것**
- 진입점 (`index.jsx`)
- 루트 컴포넌트 (`App.jsx`) — widget 조합과 전역 상태 관리
- 전역 스타일 (`App.css`)

**금지**
- 비즈니스 로직 (features/entities로)
- 특정 도메인에만 쓰이는 UI (widgets로)
- 다른 레이어가 app을 import하는 것 — app은 최상위 레이어
