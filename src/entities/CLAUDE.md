# entities/

프로젝트의 핵심 비즈니스 도메인 모델.

**현재 entity 목록**
- `satellite/` — GPS 위성: CelesTrak TLE fetch·파싱, `{ inc, raan, phase, speed }` 궤도 요소

**구조**
```
<entity>/
├── api/      # 외부 데이터 fetch·파싱
├── model/    # 도메인 상태·로직 (필요 시)
├── ui/       # 엔티티 표현 컴포넌트 (필요 시)
└── index.js  # Public API
```

**금지**
- 같은 레이어의 다른 entity import (상위 레이어로 올릴 것)
- features/widgets/app import
