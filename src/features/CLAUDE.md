# features/

사용자에게 비즈니스 가치를 제공하는 재사용 가능한 기능 단위.

**현재 feature 목록**
- `trilateration/` — 4개 이상의 의사거리로 수신기 위치를 역산하는 삼변측량 알고리즘

**구조**
```
<feature>/
├── lib/      # 순수 로직
├── ui/       # 기능 전용 UI (필요 시)
└── index.ts  # Public API
```

**추가 기준** — 재사용되는 기능만 여기에 둔다.
한 widget에서만 쓰이는 로직은 해당 widget의 `model/` 또는 `lib/` 안에 둔다.

**금지**
- 같은 레이어의 다른 feature import
- widgets/app/pages import
