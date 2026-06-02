# widgets/

독립적으로 동작하는 큰 UI 블록. 각 widget은 자체 폴더를 가진다.

**현재 widget 목록**
- `simulation-canvas/` — Three.js 캔버스 + 시뮬레이션 엔진
- `hud/` — 위성 신호 데이터 패널
- `controls/` — 노이즈·시간 슬라이더, 행성 선택, 자동 목표 체크박스
- `title-badge/` — UTC 시각 및 시간 배속 표시
- `legend/` — 색상 범례
- `fullscreen-btn/` — 전체화면 토글 버튼

**구조** (각 widget 폴더)
```
<widget>/
├── ui/       # React 컴포넌트
├── model/    # 비즈니스 로직, 상태 (필요 시)
├── lib/      # 내부 유틸 (필요 시)
└── index.ts  # Public API — 외부는 반드시 이것만 import
```

**금지**
- 같은 레이어의 다른 widget import
- app/pages를 import
- index.ts를 거치지 않은 내부 경로 직접 import (외부에서)
