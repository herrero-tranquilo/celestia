# Celestia — Claude Instructions

- 개발 서버(npm run dev, vite 등)를 자동으로 실행하지 않는다. UI 확인이 필요하면 사용자에게 직접 실행을 요청한다.
- git commit은 사용자가 명시적으로 요청할 때만 실행한다. 작업이 완료되어도 자동으로 커밋하지 않는다.

# 개발 방식

## **TDD (Test-Driven Development)**

- 새 기능 구현 전 반드시 테스트를 먼저 작성한다.
- 테스트가 실패하는 것을 확인한 뒤 구현 코드를 작성한다.
- 구현 후 테스트가 통과하면 리팩터링한다. (Red → Green → Refactor)
- 테스트 없이 기능 코드를 먼저 작성하지 않는다.

## **컴포넌트 분리**

- 파일당 컴포넌트 1개. 파일명 = 컴포넌트명.
- 의미 있는 단위로 쪼개어 `components/` 하위에 기능별 폴더로 구성한다.
- `input`, `button`, `label` 등 재사용 가능한 UI 원자는 `components/design-system/`에 작성한다.
- design-system 컴포넌트는 특정 도메인에 의존하지 않는다.

## **FSD (Feature-Sliced Design) 아키텍처**

참고: https://feature-sliced.design/kr/docs/get-started/overview

`src/` 하위를 아래 레이어 순서로 구성한다. **상위 레이어만 하위 레이어를 참조할 수 있다 (단방향 의존성).**

```
src/
├── app/          # 진입점, 전역 Provider, 라우팅, 전역 스타일
├── pages/        # 라우트 단위 화면 (이 프로젝트는 단일 페이지)
├── widgets/      # 독립적으로 동작하는 대형 UI 블록 (HUD, Controls 등)
├── features/     # 사용자 가치를 제공하는 기능 단위 (trilateration, gps-feed 등)
├── entities/     # 비즈니스 엔티티 (satellite, receiver 등)
└── shared/       # 레이어 무관 공통 코드 (ui, lib, api, config)
    ├── ui/       # 도메인 비의존 UI 원자 (Button, Slider 등 — 구 design-system)
    ├── lib/      # 순수 유틸리티
    ├── api/      # 외부 API 클라이언트
    └── config/   # 상수, 환경 설정
```

각 Slice 내부는 역할별 Segment로 나눈다: `ui/`, `model/`, `api/`, `lib/`, `config/`

규칙:
- 같은 레이어 내 다른 Slice를 직접 import하지 않는다.
- 하위 레이어(shared → entities → features → widgets → pages → app)를 건너뛰어 참조하지 않는다.
- Slice의 공개 인터페이스는 `index.ts`(Public API)로만 노출한다. 내부 경로 직접 import 금지.

## **컨텍스트 관리**

- 사용량 5% 이하가 되기 전, 현재 작업 중인 의미 있는 단위를 완전히 마무리한다.
- 중간에 끊기지 않도록, 5% 이하 시점이 가까워지면 진행 중인 작업을 즉시 완료 가능한 범위로 좁혀 끝낸다.
- 컴파일 오류, 실패한 테스트, 반쪽짜리 리팩터링 상태로 세션을 끝내지 않는다.

# 기능 관리 방식

## **테스트 단계 분리**

- Playwright와 Vitest를 테스트 도구로 활용한다.
- 테스트는 `unit`, `integration`, `e2e` 단계로 나누고, 각 단계의 검증 범위가 불필요하게 겹치지 않도록 작성한다.
- `unit` 테스트는 순수 함수, 상태 계산, 작은 유틸리티, 개별 store 로직처럼 브라우저나 실제 렌더링이 필요 없는 최소 단위를 검증한다.
- `integration` 테스트는 UI 컴포넌트 조합, store와 컴포넌트 연결, 사용자 입력에 따른 컴포넌트 상태 변화처럼 여러 모듈이 함께 동작하는 범위를 Vitest와 Testing Library로 검증한다.
- `e2e` 테스트는 Playwright로 실제 브라우저에서 확인이 꼭 필요한 핵심 사용자 플로우 동작을 검증한다.
- 동일한 요구사항을 여러 단계에서 반복 검증하지 않는다. 낮은 단계에서는 원인에 가까운 로직을 검증하고, 높은 단계에서는 사용자가 실제로 체감하는 결과만 검증한다.
- UI 컴포넌트의 세부 렌더링과 상태 변화는 unit/integration에서 다루고, 전체 유저 플로우와 브라우저/캔버스 동작 보장은 e2e에서 다룬다.

## **E2E 테스트 기반 명세**

- 기능 명세, 진행 상태, TODO는 문서가 아니라 e2e 테스트 코드로 작성하고 관리한다.
- 문서는 쉽게 오래되고 실제 동작을 보장하지 않으므로, 구현해야 할 기능과 완료 여부는 Playwright e2e 테스트로 표현한다.
- 아직 구현되지 않은 기능은 `test.fail`, `test.fixme`, `test.skip` 등 Playwright의 명시적 상태 표기를 사용해 추적한다.
- 기능이 완료되면 해당 e2e 테스트가 실제 브라우저에서 통과해야 하며, 별도 문서의 체크리스트만으로 완료 처리하지 않는다.
- 새 기능을 시작할 때는 먼저 e2e 테스트로 기대 동작을 작성하고, 실패를 확인한 뒤 구현한다.
