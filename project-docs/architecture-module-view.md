# TablePlay Module View Architecture

## 1. 개요

TablePlay는 오목, 틱택토, 블랙잭, 섯다를 제공하는 웹 기반 보드·카드게임 서비스이다.
본 문서는 다음 두 가지 Module View 스타일을 결합하여 시스템 모듈 구조를 정의한다.

- Layered style: 책임과 의존성에 따라 계층을 분리한다.
- Decomposition style: 각 계층을 업무 기능과 도메인 기능 모듈로 분해한다.

## 1.1 도메인 모델 구성

도메인 모델의 주요 클래스는 다음과 같다.

```text
User
├─ GameRecord
├─ GameRoom
│  └─ RoomParticipant
└─ Player
   └─ PlayerAction

Game
├─ GameType
├─ GameResult
├─ RuleGuide
├─ OmokGame ───── Board ───── Stone / Mark
├─ Tic-Tac-Toe Game ─ Board ─ Stone / Mark
├─ BlackjackGame ─── Dealer ─ Hand ─ Card
└─ SeotdaGame ────── Hand ─ HandCombination
```

공통 게임 상태는 `Game`이 관리하고, 게임별 규칙과 상태는 `OmokGame`, `Tic-Tac-Toe Game`, `BlackjackGame`, `SeotdaGame`이 확장한다. `GameRoom`은 참가자와 게임을 연결하며, `GameResult`와 `GameRecord`는 종료 결과와 사용자 전적을 관리한다.

## 2. 전체 모듈 구조

```plantuml
@startuml
title TablePlay Module View - Layered and Decomposition
skinparam componentStyle rectangle
skinparam packageStyle rectangle

package "Presentation Layer" {
  [Web UI] as WebUI
  [User API] as UserAPI
  [Game API] as GameAPI
  [Room API] as RoomAPI
  [WebSocket Gateway] as Gateway
}

package "Application Layer" {
  [User Management] as UserMgmt
  [Game Selection] as GameSelect
  [Single Play] as SinglePlay
  [Room Management] as RoomMgmt
  [Multiplayer Session] as MultiSession
  [Record Management] as RecordMgmt
  [Rule Guide] as RuleGuide
}

package "Domain Layer" {
  [Game Session] as GameSession
  [Player and Turn] as PlayerTurn
  [Game Action] as GameAction
  [Game Result] as GameResult
  [Omok] as Omok
  [TicTacToe] as TicTacToe
  [Blackjack] as Blackjack
  [Seotda] as Seotda
}

package "Infrastructure Layer" {
  [User Repository] as UserRepo
  [Room Repository] as RoomRepo
  [Game Record Repository] as RecordRepo
  [Database] as Database
  [Authentication] as Auth
  [WebSocket Adapter] as WSAdapter
}

WebUI --> UserAPI
WebUI --> GameAPI
WebUI --> RoomAPI
UserAPI --> UserMgmt
GameAPI --> GameSelect
GameAPI --> SinglePlay
RoomAPI --> RoomMgmt
Gateway --> MultiSession

SinglePlay --> GameSession
SinglePlay --> Omok
SinglePlay --> TicTacToe
SinglePlay --> Blackjack
SinglePlay --> Seotda
MultiSession --> RoomMgmt
MultiSession --> GameSession
RecordMgmt --> GameResult
RuleGuide --> Omok
RuleGuide --> TicTacToe
RuleGuide --> Blackjack
RuleGuide --> Seotda

UserMgmt --> UserRepo
RoomMgmt --> RoomRepo
RecordMgmt --> RecordRepo
UserAPI --> Auth
Gateway --> WSAdapter
UserRepo --> Database
RoomRepo --> Database
RecordRepo --> Database
@enduml
```

## 3. Layered style

### 3.1 Presentation Layer

사용자 요청을 받고 결과를 화면 또는 실시간 이벤트로 전달한다.

| 모듈 | 책임 |
|---|---|
| Web UI | 홈, 게임 선택, 게임 화면, 로비, 전적 화면 제공 |
| User API | 회원가입, 로그인, 사용자 정보 요청 처리 |
| Game API | 게임 목록, 게임 시작, 게임 행동 요청 처리 |
| Room API | 방 목록, 방 생성, 방 입장, 로비 요청 처리 |
| WebSocket Gateway | 멀티플레이 게임 상태와 행동 결과의 실시간 전달 |

Presentation 계층은 게임 규칙을 직접 판정하지 않는다. 요청 형식 검증과 응답 변환만 수행한다.

### 3.2 Application Layer

사용자 요청을 유스케이스 단위로 조정하고 도메인 객체와 저장소를 연결한다.

| 모듈 | 주요 유스케이스 |
|---|---|
| User Management | 회원가입, 로그인, 사용자 정보 조회·수정·탈퇴 |
| Game Selection | 게임 및 싱글·멀티플레이 모드 선택 |
| Single Play | 컴퓨터 대전 시작, 컴퓨터 행동 생성, 게임 종료 처리 |
| Room Management | 방 생성, 입장, 비밀번호 검증, 준비 상태, 게임 시작 |
| Multiplayer Session | 턴 전달, 행동 중계, 게임 상태 동기화 |
| Record Management | 게임 결과 저장, 게임별 전적 조회, 최근 결과 조회 |
| Rule Guide | 게임 규칙, 가능한 행동, 승패 조건 제공 |

Application 계층은 하나의 유스케이스에 필요한 여러 도메인 객체의 협력을 조정한다.
복잡한 게임 규칙 자체는 Domain 계층에 위임한다.

### 3.3 Domain Layer

게임의 핵심 규칙과 상태를 관리한다. 서버에서 최종적인 행동 유효성 및 승패를 검증하는 계층이다.

#### 공통 도메인 모듈

| 모듈 | 책임 |
|---|---|
| Game Session | 게임 상태, 시작·진행·종료 상태 관리 |
| Player and Turn | 플레이어, 플레이어 유형, 턴 순서 및 현재 차례 관리 |
| Game Action | 플레이어 행동, 행동 유형, 유효성 관리 |
| Game Result | 승자, 패배자, 무승부 및 종료 결과 관리 |
| Rule Guide | 기본 규칙, 승리 조건, 가능한 행동 설명 |

#### 게임별 도메인 모듈

| 모듈 | 책임 |
|---|---|
| Omok | 바둑판, 돌 배치, 오목 연속 개수와 승리 조건 판정 |
| TicTacToe | 게임판, 말 배치, 가로·세로·대각선 승리 및 무승부 판정 |
| Blackjack | 덱, 플레이어·딜러 패, 카드 합계, 버스트, 블랙잭, 딜러 규칙 판정 |
| Seotda | 덱, 플레이어 패, 패 조합, 조합 우열 및 승패 판정 |

각 게임 모듈은 공통 게임 인터페이스를 구현하되, 다른 게임 모듈의 내부 규칙에는 의존하지 않는다.

### 3.4 Infrastructure Layer

도메인과 애플리케이션이 필요로 하는 외부 기술을 구현한다.

| 모듈 | 책임 |
|---|---|
| User Repository | 사용자 정보 저장·조회 |
| Room Repository | 게임방과 참가자 상태 저장·조회 |
| Game Record Repository | 게임 결과와 전적 저장·조회 |
| Database | 영속 데이터 저장 |
| Authentication | 로그인 인증, 세션 또는 토큰 검증 |
| WebSocket Adapter | WebSocket 연결, 채널, 이벤트 송수신 |

Infrastructure의 저장소 구현은 Application 또는 Domain에서 정의한 인터페이스를 구현한다.

## 4. Decomposition style

### 4.1 사용자 기능 모듈

```text
User Management
├─ Account Registration
├─ Authentication
├─ User Profile
└─ Account Withdrawal
```

### 4.2 게임 선택 및 플레이 모듈

```text
Game Management
├─ Game Catalog
├─ Mode Selection
├─ Single Play
│  ├─ Computer Player
│  └─ Single Game Session
└─ Multiplayer Play
   ├─ Room Management
   ├─ Lobby
   └─ Multiplayer Game Session
```

### 4.3 게임 규칙 모듈

```text
Game Rules
├─ Common Game Rule
├─ Omok Rule
├─ TicTacToe Rule
├─ Blackjack Rule
└─ Seotda Rule
```

### 4.4 전적 모듈

```text
Record Management
├─ Game Result Storage
├─ Game Statistics
├─ Recent Results
└─ Game-specific Record Query
```

## 5. 주요 의존성 규칙

1. Presentation은 Application의 유스케이스만 호출한다.
2. Presentation은 게임별 Domain 객체를 직접 생성하거나 조작하지 않는다.
3. Application은 Domain의 규칙과 상태를 호출하여 유스케이스를 수행한다.
4. 게임별 Domain 모듈은 서로 직접 의존하지 않는다.
5. 저장소 인터페이스는 Application 또는 Domain에 두고, 구현은 Infrastructure에 둔다.
6. Database 접근은 Infrastructure 모듈을 통해서만 수행한다.
7. 클라이언트는 승패를 확정하지 않으며, 서버 Domain 모듈이 최종 판정한다.
8. WebSocket은 상태 전달 수단이며, 게임 규칙과 승패 판정 책임을 갖지 않는다.
9. 멀티플레이 세션은 서버에서 현재 턴과 게임 상태를 관리한다.

## 6. 요구사항과 모듈 매핑

| 요구사항 영역 | 담당 모듈 |
|---|---|
| FR-UM 사용자 관리 | User Management, Authentication, User Repository |
| FR-GS 게임·모드 선택 | Game Selection, Game Catalog |
| FR-SP 싱글플레이 | Single Play, Computer Player, 게임별 Domain |
| FR-MR 멀티플레이 방 관리 | Room Management, Lobby, Room Repository |
| FR-GP 게임 진행 | Game Session, Player and Turn, Game Action, 게임별 Domain |
| FR-RG 규칙 안내 | Rule Guide, 게임별 Rule 모듈 |
| FR-RE 전적 관리 | Record Management, Game Result, Game Record Repository |
| NFR-02 실시간 통신 | Multiplayer Session, WebSocket Gateway, WebSocket Adapter |
| NFR-03 서버 검증·보안 | Domain Layer, Authentication, Infrastructure |

## 7. 설계 원칙

- 게임 규칙은 서버를 단일 진실 공급원으로 사용한다.
- 공통 게임 흐름은 재사용하고, 게임별 규칙은 독립적으로 확장한다.
- 싱글플레이와 멀티플레이는 같은 Domain 게임 모듈을 공유한다.
- 저장소와 통신 기술을 교체해도 Domain 규칙이 변경되지 않도록 한다.
- 초기 구현은 하나의 배포 단위로 구성하되, 모듈 경계를 유지하여 향후 확장에 대비한다.
