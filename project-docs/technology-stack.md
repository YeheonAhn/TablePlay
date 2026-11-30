# TablePlay 구현 기술 스택 정의

## 1. 목적

TablePlay의 웹 프론트엔드, 게임 서버, 실시간 통신, 데이터 저장에 사용할 구현 기술을 정의한다.

## 2. 기술 스택 요약

| 영역 | 선택 기술 | 적용 목적 |
|---|---|---|
| Frontend 언어 | TypeScript | 정적 타입 기반의 안전한 UI 개발 |
| Frontend 프레임워크 | React | 화면과 게임 컴포넌트 구성 |
| Frontend 빌드 도구 | Vite | 빠른 개발 서버와 번들링 |
| Backend 언어 | TypeScript | 프론트엔드와 언어 통일 및 타입 공유 |
| Backend 프레임워크 | NestJS | 모듈 기반 서버 구조와 의존성 관리 |
| 실시간 통신 | WebSocket | 멀티플레이 게임 상태와 행동 전달 |
| Database | PostgreSQL | 사용자, 방, 게임 결과, 전적 저장 |
| ORM | Prisma | 타입 안전한 데이터베이스 접근 |
| 인증 | JWT 기반 인증 | 로그인 사용자 식별 및 API 접근 제어 |
| 테스트 | Jest | 도메인 규칙과 서버 기능 검증 |

## 3. Frontend

### 3.1 React + TypeScript

React를 사용하여 다음 화면을 컴포넌트 단위로 구현한다.

- 홈 및 게임 선택 화면
- 싱글플레이 게임 화면
- 멀티플레이 방 목록과 방 생성 화면
- 멀티플레이 로비와 게임방 화면
- 사용자 정보 화면
- 게임별 전적 화면

TypeScript를 사용하여 게임 상태, 플레이어 행동, 서버 이벤트, API 응답의 데이터 형식을 명확히 정의한다.

### 3.2 Vite

Vite는 프론트엔드 개발 서버와 빌드 도구로 사용한다. 개발 중 빠른 갱신을 지원하고, 배포 시 정적 파일을 생성한다.

### 3.3 Frontend 상태 관리

상태는 다음과 같이 구분한다.

- 화면 내부 상태: React 상태 관리
- 로그인 사용자와 공통 UI 상태: 전역 상태 관리
- 게임방 및 게임 세션 상태: WebSocket 이벤트 기반 상태 관리
- 서버 조회 데이터: API 응답 캐시와 조회 상태 관리

## 4. Backend

### 4.1 NestJS + TypeScript

NestJS의 모듈 구조를 TablePlay의 Module View와 대응시킨다.

```text
Backend
├─ UserModule
├─ GameModule
├─ RoomModule
├─ MultiplayerModule
├─ RecordModule
├─ RuleGuideModule
└─ AuthModule
```

각 모듈은 Controller, Application Service, Domain Service, Repository Interface를 분리하여 계층 구조를 유지한다.

### 4.2 REST API

회원 관리, 게임 목록, 방 목록, 전적 조회 등 요청-응답 방식의 기능은 REST API로 제공한다.

예시:

```text
POST /api/auth/register
POST /api/auth/login
GET  /api/games
GET  /api/rooms
POST /api/rooms
GET  /api/records
```

### 4.3 WebSocket

멀티플레이에서 다음 정보를 실시간으로 전달한다.

- 방 참가와 퇴장
- 준비 상태 변경
- 게임 시작
- 플레이어 행동
- 현재 턴 변경
- 게임 상태 변경
- 게임 종료 및 결과

게임 규칙과 승패 판정은 서버에서 수행한다. WebSocket은 이벤트 전달을 담당하며, 클라이언트의 결과를 그대로 신뢰하지 않는다.

## 5. 게임 도메인 구현

공통 게임 인터페이스를 정의하고 게임별 규칙 모듈이 이를 구현한다.

```text
GameRule
├─ OmokRule
├─ TicTacToeRule
├─ BlackjackRule
└─ SeotdaRule
```

각 규칙 모듈은 다음 책임을 갖는다.

- 플레이어 행동 유효성 검사
- 다음 게임 상태 생성
- 턴 진행 처리
- 승리·패배·무승부 판정
- 게임 종료 여부 판단
- 규칙 안내 데이터 제공

## 6. Database

PostgreSQL을 관계형 데이터베이스로 사용한다.

주요 저장 대상은 다음과 같다.

| 데이터 | 저장 내용 |
|---|---|
| User | 사용자 계정, 닉네임, 이메일, 계정 상태 |
| GameRoom | 방 이름, 비밀번호 정보, 게임 종류, 방 상태 |
| RoomParticipant | 방 참가자, 준비 상태, 입장 시각 |
| GameSession | 게임 상태, 현재 턴, 시작·종료 시각 |
| GameResult | 승자, 무승부 여부, 종료 결과 |
| GameRecord | 사용자별 게임 종류, 플레이 모드, 결과, 플레이 시각 |

게임 진행 중인 세션 상태는 실시간 서버 메모리에서 관리할 수 있으며, 종료 후 결과와 전적은 PostgreSQL에 저장한다.

## 7. ORM 및 데이터 접근

Prisma를 사용하여 데이터베이스 스키마와 TypeScript 타입을 연결한다.

- Repository 모듈을 통해 데이터 접근을 추상화한다.
- Domain 계층이 Prisma에 직접 의존하지 않도록 한다.
- 게임 결과 저장은 서버의 게임 종료 처리 이후 수행한다.
- 사용자 비밀번호는 원문을 저장하지 않고 해시하여 저장한다.

## 8. 인증 및 보안

- 로그인 성공 후 JWT를 발급한다.
- 인증이 필요한 API와 WebSocket 연결은 JWT를 검증한다.
- 방 비밀번호는 해시 또는 안전한 검증 방식으로 처리한다.
- 사용자 정보와 게임 결과 접근 시 사용자 권한을 확인한다.
- 게임 행동과 승패는 서버 도메인 모듈에서 검증한다.

## 9. 테스트

Jest를 사용하여 다음 항목을 테스트한다.

- 오목의 오목 성립 및 금지 행동
- 틱택토의 승리와 무승부
- 블랙잭의 카드 합계, 버스트, 딜러 규칙
- 섯다의 패 조합과 우열 비교
- 방 생성·입장·준비·게임 시작 조건
- 턴이 아닌 사용자의 행동 제한
- 게임 결과 및 전적 저장
- 인증되지 않은 요청의 접근 제한

## 10. 기술 선택 원칙

1. 프론트엔드와 백엔드의 주 언어를 TypeScript로 통일한다.
2. 도메인 규칙은 프레임워크와 데이터베이스에서 독립시킨다.
3. 싱글플레이와 멀티플레이가 동일한 게임 규칙 모듈을 공유한다.
4. 실시간 통신과 게임 규칙 판정을 분리한다.
5. 초기에는 하나의 백엔드 애플리케이션으로 구현하되, 모듈 경계를 유지한다.
