# TablePlay 아키텍처 및 운영 환경

## 1. 문서 범위

이 문서는 TablePlay의 구현 기술, 개발 환경, 프로젝트 폴더 구조, 운영 환경 및 배치 아키텍처를 정의한다.

Module View는 별도 문서인 `architecture-module-view.md`에서 관리한다.

## 2. 구현 기술 스택


| 영역             | 기술                  | 용도                        |
| -------------- | ------------------- | ------------------------- |
| Frontend       | React + TypeScript  | 웹 UI와 게임 화면 구현            |
| Frontend Build | Vite                | 개발 서버와 정적 파일 빌드           |
| Backend        | NestJS + TypeScript | REST API와 게임 서버 구현        |
| 실시간 통신         | WebSocket           | 멀티플레이 상태와 행동 전달           |
| Database       | PostgreSQL          | 사용자, 방, 세션, 행동, 결과, 전적 저장 |
| ORM            | Prisma              | 타입 안전한 데이터베이스 접근          |
| 인증             | JWT                 | 로그인과 API·WebSocket 인증     |
| 테스트            | Jest                | 게임 규칙과 서버 기능 테스트          |
| 형상 관리          | GitHub              | 소스 코드 관리 및 자동 배포 연동       |


## 3. 개발 환경

### 3.1 로컬 개발 도구


| 항목           | 선택 사항                               |
| ------------ | ----------------------------------- |
| 운영체제         | Windows                             |
| IDE          | Orca                                |
| 런타임          | Node.js LTS                         |
| 패키지 관리자      | npm                                 |
| 데이터베이스 개발 환경 | Docker PostgreSQL 또는 Neon 개발 데이터베이스 |
| API 테스트      | REST Client 또는 Postman              |
| 브라우저 테스트     | Chrome 또는 Chromium 기반 브라우저          |
| 코드 품질        | ESLint, Prettier                    |
| 버전 관리        | Git, GitHub                         |


### 3.2 로컬 실행 구성

```text
Frontend   http://localhost:5173
Backend    http://localhost:3000
WebSocket  ws://localhost:3000
Database   postgresql://localhost:5432/tableplay
```

Frontend는 Backend의 REST API와 WebSocket 주소를 환경 변수로 참조한다. Backend는 로컬 PostgreSQL 또는 Neon 개발 데이터베이스를 사용한다.

### 3.3 개발 환경 변수

Frontend `.env.local`:

```text
VITE_API_BASE_URL=http://localhost:3000/api
VITE_WS_BASE_URL=ws://localhost:3000
```

Backend `.env`:

```text
DATABASE_URL=postgresql://tableplay:password@localhost:5432/tableplay
JWT_SECRET=local-development-secret
FRONTEND_ORIGIN=http://localhost:5173
PORT=3000
```

비밀키와 실제 운영 데이터베이스 접속 정보는 Git에 커밋하지 않는다.

## 4. 프로젝트 폴더 구성

```text
tableplay/
├─ apps/
│  ├─ web/                         # React + Vite Frontend
│  │  ├─ public/
│  │  └─ src/
│  │     ├─ app/                   # 앱 진입점과 전역 설정
│  │     ├─ pages/                 # 홈, 게임, 로비, 마이페이지
│  │     ├─ features/              # 사용자 기능 단위 UI와 상태
│  │     │  ├─ auth/
│  │     │  ├─ game-selection/
│  │     │  ├─ single-play/
│  │     │  ├─ multiplayer/
│  │     │  └─ records/
│  │     ├─ games/                 # 게임별 화면과 입력 처리
│  │     │  ├─ omok/
│  │     │  ├─ tic-tac-toe/
│  │     │  ├─ blackjack/
│  │     │  └─ seotda/
│  │     ├─ components/            # 공통 UI 컴포넌트
│  │     ├─ api/                   # REST API 클라이언트
│  │     ├─ websocket/             # WebSocket 연결과 이벤트 처리
│  │     ├─ stores/                # 전역 상태
│  │     ├─ types/                 # Frontend 타입
│  │     └─ styles/
│  │
│  └─ server/                      # NestJS Backend
│     └─ src/
│        ├─ main.ts
│        ├─ app.module.ts
│        ├─ modules/
│        │  ├─ auth/
│        │  ├─ users/
│        │  ├─ games/
│        │  │  ├─ common/
│        │  │  ├─ omok/
│        │  │  ├─ tic-tac-toe/
│        │  │  ├─ blackjack/
│        │  │  └─ seotda/
│        │  ├─ rooms/
│        │  ├─ multiplayer/
│        │  ├─ records/
│        │  └─ rule-guide/
│        ├─ common/                 # 공통 예외, 인증, 응답, 로깅
│        └─ config/                 # 환경 변수와 서버 설정
│
├─ packages/
│  ├─ shared-types/                 # Frontend·Backend 공유 타입
│  └─ eslint-config/                # 공통 ESLint 설정
│
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed.ts
│
├─ tests/
│  ├─ e2e/
│  └─ fixtures/
├─ docs/
├─ .env.example
├─ .gitignore
├─ package.json
├─ tsconfig.json
└─ README.md
```

### 4.1 폴더 구성 원칙

- `apps/web`과 `apps/server`를 배포 단위별로 분리한다.
- 게임 규칙은 `apps/server/src/modules/games` 아래에서 게임별로 분리한다.
- 싱글플레이와 멀티플레이는 게임 규칙 모듈을 공유한다.
- Prisma 스키마와 마이그레이션은 루트의 `prisma`에서 통합 관리한다.
- Frontend와 Backend가 공유해야 하는 DTO·이벤트 타입은 `packages/shared-types`에 둔다.
- 도메인 규칙은 Controller, React 컴포넌트, Prisma 코드에 직접 작성하지 않는다.

## 5. 무료 운영 환경


| 구성 요소    | 호스팅                     | 배포 대상              |
| -------- | ----------------------- | ------------------ |
| Frontend | Cloudflare Pages Free   | React + Vite 빌드 결과 |
| Backend  | Render Web Service Free | NestJS 애플리케이션      |
| Database | Neon PostgreSQL Free    | PostgreSQL 데이터베이스  |
| Source   | GitHub Free             | 소스 코드와 배포 트리거      |


### 5.1 Frontend

Cloudflare Pages에 React 빌드 결과를 배포한다. GitHub 저장소와 연결하여 Frontend 변경 시 자동 빌드·배포한다.

### 5.2 Backend

Render Web Service에 NestJS를 배포한다. REST API와 WebSocket을 같은 Backend 서비스에서 제공한다.

무료 서비스는 유휴 시간 후 절전될 수 있으므로 첫 요청이 지연될 수 있다. 로컬 파일은 영구 저장소로 사용하지 않고, 게임 데이터는 Neon PostgreSQL에 저장한다.

### 5.3 Database

Neon PostgreSQL에 다음 데이터를 영구 저장한다.

```text
User, GameRoom, RoomParticipant, GameSession,
GameAction, GameResult, GameRecord
```

## 6. UML Deployment View

```plantuml
@startuml
title TablePlay Deployment View
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

node "User Device" as client {
  artifact "Web Browser" as browser
}

cloud "Cloudflare Pages Free" as pages {
  artifact "React + Vite Build" as frontend
}

node "Render Web Service Free" as render {
  artifact "NestJS Backend" as backend
  component "REST API" as rest
  component "WebSocket Gateway" as websocket
}

database "Neon PostgreSQL Free" as neon {
  artifact "TablePlay Database" as database
}

cloud "GitHub Free" as github {
  artifact "Frontend Source" as frontendSource
  artifact "Backend Source" as backendSource
}

browser --> frontend : HTTPS
browser --> rest : HTTPS / REST
browser <--> websocket : WSS / WebSocket
rest --> backend
websocket --> backend
backend --> database : PostgreSQL / Prisma
frontendSource --> pages : automatic deployment
backendSource --> render : automatic deployment

note right of render
  Free plan may sleep when idle.
  The first request may be delayed.
end note

note right of neon
  Persistent users, rooms,
  sessions, actions, results,
  and records.
end note
@enduml
```

## 7. 운영 데이터 흐름

```text
Browser
  ├─ HTTPS ──> Cloudflare Pages: React 화면 로드
  ├─ HTTPS ──> Render Backend: REST API 요청
  └─ WSS ────> Render Backend: 실시간 게임 이벤트

Render Backend
  └─ TLS PostgreSQL ──> Neon: 사용자·게임·전적 데이터 저장
```

게임 행동은 서버에서 규칙을 검증한 뒤 `GameAction`과 현재 `GameSession` 상태를 저장한다. WebSocket이 끊기거나 Backend가 재기동되면 데이터베이스의 세션 상태를 기준으로 게임을 복구한다.

## 8. 무료 운영 제약

- 무료 플랜의 사용량 한도 내에서만 비용이 발생하지 않는다.
- Render Backend는 절전 후 기동 지연이 발생할 수 있다.
- 무료 플랜은 고가용성이나 상시 실행을 보장하지 않는다.
- 개인 도메인, 한도 초과 사용량, 추가 백업 등은 별도 비용이 발생할 수 있다.
- 사용자가 증가하면 Backend와 Database를 유료 플랜으로 전환한다.

