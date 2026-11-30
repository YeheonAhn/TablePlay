# TablePlay 작업 진행 상태


## 프로젝트 진행 우선순위

## 작업 진행 기록

### 게임 도메인 우선순위 변경

- 현재 4개 게임 중 블랙잭만 우선 구현한다.
- 오목, 틱택토, 섯다는 프로젝트 전체 기능 구현과 통합 검증 완료 후 추가한다.

### 블랙잭 게임 세션 API 연결

- 싱글 블랙잭 세션 생성 시 초기 엔진 상태 저장
- `POST /api/game-sessions/:sessionId/actions` 추가
- `HIT`·`STAND` 액션 처리 및 세션 상태 갱신
- `game_actions` 액션 이력 저장
- 게임 종료 시 `GameStatus.FINISHED` 기록
- 복원용 덱은 DB에 저장하되 외부 API 응답에서는 제거
- 게임 세션 API 통합 검증 성공
- 다음 작업: 블랙잭 화면과 API 연결을 위한 Frontend 기반 구현

### 블랙잭 Frontend 및 API 연결

- 로그인·회원가입 화면 추가
- 블랙잭 싱글플레이 세션 생성 연결
- `HIT`·`STAND` 액션 연결
- 카드·게임 결과 화면 추가
- Vite 환경 변수 타입 선언 추가
- Frontend production build 성공
- Backend 프로세스 및 3000번 포트 점유 해제 확인
- 다음 작업: 전체 Frontend·Backend 통합 점검

### 전체 Frontend·Backend 통합 점검

- PostgreSQL migration status: up to date
- Backend production build 성공
- Backend 블랙잭 테스트 5개 통과
- Frontend production build 성공
- Frontend preview HTTP 200 확인
- Backend health API HTTP 200 확인
- PostgreSQL health API HTTP 200 확인
- 점검 종료 후 Backend·Frontend 프로세스 및 3000·5173 포트 점유 해제 확인
- Vite 개발 서버는 Windows 제한 환경에서 상위 디렉터리 접근 거부가 발생하여 production preview로 실행 검증
- 다음 작업: 배포 환경 구성 및 운영 점검

### Mockup 기반 UI 보완

- `project-docs/Mockup.png`의 홈 화면 구조를 확인하고 UI에 반영
- 크림색 배경과 얇은 가이드 라인 적용
- 상단 TABLEPLAY 로고·전적·마이페이지·프로필 영역 추가
- 중앙 헤드라인과 싱글/멀티 플레이 선택 영역 추가
- 오목·틱택토·블랙잭·섯다 파스텔 게임 카드 구성
- 현재 구현 범위인 블랙잭 카드만 활성화하고 나머지는 준비 중 표시
- 블랙잭 게임 화면도 Mockup 색상 체계에 맞게 조정
- Frontend production build 성공
- 다음 작업: 배포 환경 구성 및 운영 점검

### 로컬 회원가입 오류 수정

- 원인: Frontend가 `127.0.0.1:5173`으로 실행될 때 Backend CORS 허용 origin은 `localhost:5173`만 포함
- 수정: `localhost:5173`과 `127.0.0.1:5173`을 모두 CORS 허용
- Backend 재빌드 및 재실행 성공
- CORS preflight 응답 및 회원가입 API 성공 확인

### Vite 개발 서버 오류 수정

- 원인: Windows 제한 환경에서 React 19·React DOM·scheduler의 CommonJS 상대 경로를 Vite esbuild가 해석하지 못함
- Vite 개발 서버 전용 alias로 해당 패키지의 development CJS 파일을 직접 연결
- `--configLoader runner`를 `dev`, `build`, `preview` 명령에 적용
- `npm run dev --workspace @tableplay/web` 정상 실행 확인
- Frontend HTTP 200 및 Backend health HTTP 200 확인
- Frontend production build 성공

### 블랙잭 UI 안내 보완

- 딜러와 플레이어 손패의 현재 합계 표시
- 에이스를 1 또는 11로 계산하는 Frontend 표시 로직 추가
- 목표·HIT·STAND·승리 조건을 설명하는 게임 방법 영역 추가
- Frontend production build 및 HTTP 200 확인

### 사용자 계정 화면 및 인증 유지 보완

- 게임 방법 소제목을 `블랙잭 게임 방법`으로 명시
- 새로고침 후에도 `localStorage` access token으로 로그인 유지
- 프로필 원형 버튼을 `로그아웃` 텍스트 버튼으로 변경
- 마이페이지 연결
  - 회원 이메일 확인
  - 닉네임 수정
  - 회원탈퇴
- 전적 페이지 연결 및 사용자별 전적 조회
- Backend 사용자 정보 수정·탈퇴 API 추가
- 회원정보 조회·수정·전적 조회·탈퇴 API 통합 검증 성공
- Backend·Frontend build 성공 및 실행 상태 확인

### 전적·게임 방법 UI 수정

- 전적 화면의 마이페이지 버튼이 한 번 클릭으로 마이페이지로 이동하도록 수정
- 게임 방법 제목을 `게임 방법`으로 변경
- 제목 왼쪽 위에 `블랙잭` 머리말 추가
- Frontend build 및 HTTP 200 확인

### 마이페이지·게임 방법 위치 수정

- 마이페이지에서 전적 화면으로 한 번에 이동하도록 Header 연결 수정
- `블랙잭` 머리말을 `게임 방법` 제목과 설명 항목 사이로 이동
- Frontend build 및 HTTP 200 확인

### 멀티플레이 기반 구현

- Nest WebSocket Gateway 및 `ws` adapter 추가
- WebSocket Bearer token 인증
- 방 참가·퇴장·준비 상태 이벤트 구현
- 게임 세션 액션 상태 전달 이벤트 구현
- Frontend 친구 플레이 로비 추가
  - 방 목록 조회
  - 방 생성
  - WebSocket 방 입장
  - 준비 상태 변경
- 방 응답에서 비밀번호 해시 제거
- 두 WebSocket 클라이언트의 방 이벤트 동기화 검증 성공
- Backend·Frontend build 및 HTTP 200 확인
- 친구와 플레이 버튼에 명시적 로비 전환 처리 추가

### 블랙잭 핵심 규칙 구현

- 공통 `GameEngine<State, Action>` 인터페이스 추가
- 블랙잭 카드·핸드·상태·액션 타입 추가
- 덱 생성 및 셔플
- 에이스의 1/11 자동 계산
- 내추럴 블랙잭 판정
- Hit, Stand 처리
- 딜러 17 이상까지 드로우
- 버스트·승패·무승부 판정
- 블랙잭 규칙 단위 테스트 5개 통과
- Backend production build 성공
- 다음 작업: 블랙잭 엔진을 게임 세션 API와 연결

### 사용자·방·게임 세션 구현 결과

- 사용자 API: `GET /api/users/me`, `GET /api/users/me/records`
- 방 API: 목록·상세·생성·입장·퇴장·준비 상태
- 게임 세션 API: 싱글·멀티 세션 생성 및 상세 조회
- 인증 사용자 기반 접근 제어 적용
- Backend 빌드 및 DB 통합 검증 성공
- 방 생성 트랜잭션의 커밋 전 조회 문제 수정
- 작업 종료 후 Backend 프로세스 및 3000번 포트 점유 해제 확인
- 다음 작업: 게임 도메인 핵심 규칙 구현

### 2026-11-23

- Prisma Client 생성 성공
  - Prisma `6.19.3`
  - 스키마: `prisma/schema.prisma`
- Backend production build 성공
  - 명령: `npm run build --workspace @tableplay/server`
- Backend 서버 재실행 성공
  - 명령: `npm run start --workspace @tableplay/server`
- API 검증 성공
  - `GET /api/health` → HTTP 200
  - `GET /api/health/db` → HTTP 200, PostgreSQL 연결 확인
- Backend 공통 기반 구현 진행
  - 필수 환경 변수 검증 추가
  - 전역 HTTP 예외 응답 필터 추가
  - Prisma 연결 생명주기 유지
- Backend 재빌드 및 재실행 검증 성공
  - `npm run build --workspace @tableplay/server`
  - `GET /api/health` → HTTP 200
  - `GET /api/health/db` → HTTP 200, PostgreSQL 연결 확인
- 인증 구조와 사용자 기능 구현 완료
  - `POST /api/auth/register`
  - `POST /api/auth/login`
  - `GET /api/auth/me` 및 Bearer 인증 가드
  - Node `crypto.scrypt` 기반 비밀번호 해시
  - HMAC-SHA256 기반 access token 발급·검증
  - 데이터베이스 모듈로 `PrismaService` export
- 인증 API 검증 성공
  - 회원가입 성공
  - 로그인 및 access token 발급 성공
  - 인증된 현재 사용자 조회 성공
- 작업 종료 후 Backend 프로세스 및 3000번 포트 점유 해제 확인
- Google OAuth 회원가입·로그인 기반 구현 완료
  - `GET /api/auth/google` Google authorization redirect
  - `GET /api/auth/google/callback` authorization code callback
  - OAuth `state` 서명 및 만료 검증
  - Google verified email 기준 기존 계정 연동 및 신규 계정 생성
  - `google_id` 저장 및 로컬 비밀번호 선택 필드 migration 적용
  - `.env.example`에 Google OAuth 환경 변수 추가
- Prisma migration 및 Client 재생성 성공
  - `20261123220500_add_google_auth`
- Backend 빌드 및 기동 검증 성공
  - health API → HTTP 200
  - Google 환경 변수 미설정 시 Google 로그인 API → HTTP 503
- 작업 종료 후 Backend 프로세스 및 3000번 포트 점유 해제 확인
- 다음 작업: Google Cloud OAuth Client 설정 후 실제 Google 로그인 연동 테스트

아래 순서대로 한 단계씩 진행한다.

1. 프로젝트 디렉토리와 기본 설정 구성
   - `apps/web`
   - `apps/server`
   - `packages/shared-types`
   - `prisma`
   - `tests`
   - TypeScript, ESLint, Prettier, npm 설정

2. 개발 환경 실행 확인
   - Frontend 실행
   - Backend 실행
   - PostgreSQL 연결
   - 기본 API와 화면 확인

3. Backend 공통 기반 구현
   - 환경 변수
   - 인증 구조
   - 공통 예외 처리
   - 데이터베이스 연결
   - 사용자·방·게임 세션 기본 모델

4. 게임 도메인 핵심 규칙 구현
   - 공통 Game 인터페이스
   - 오목
   - 틱택토
   - 블랙잭
   - 섯다

5. 싱글플레이 구현
   - 게임 시작
   - 플레이어 행동
   - 컴퓨터 행동
   - 승패 판정
   - 결과 저장

6. 사용자·전적 기능 구현
   - 회원가입·로그인
   - 사용자 정보
   - 게임 결과와 전적 조회

7. 멀티플레이 구현
   - 방 생성·입장
   - 로비
   - 준비 상태
   - WebSocket 통신
   - 게임 상태 동기화

8. Frontend 화면 완성
   - 홈
   - 게임 선택
   - 게임 화면
   - 멀티플레이 로비
   - 전적·마이페이지

9. 테스트와 배포
   - 게임 규칙 테스트
   - API·WebSocket 테스트
   - 무료 호스팅 배포
   - 환경 변수와 운영 점검

## 현재 진행 단계

- 전체 목표: TablePlay 아키텍처 설계
- 현재 작업: PostgreSQL 직접 연결 완료
- 다음 작업: 도메인 데이터베이스 스키마 설계 및 마이그레이션

## 사용자 결정 사항

- Module View 아키텍처 사용
- Layered style과 Decomposition style 결합
- 도메인 모델 문서의 제출3을 참고하여 도메인 구조 파악
- 아키텍처 표현 방식은 UML 사용
- 구현 기술 스택 초안 승인

## 확정 기술 스택

- Frontend: React + TypeScript + Vite
- Backend: NestJS + TypeScript
- 실시간 통신: WebSocket
- Database: PostgreSQL
- ORM: Prisma

## Lobby rendering fix (2026-11-24)

- Fixed a render crash caused by the room list response exposing `_count` while the frontend expected a `participants` array.
- Normalized the backend response to `participantCount` and updated the lobby list renderer.
- Frontend and Backend builds passed; `http://127.0.0.1:5173/` and `GET /api/health` both returned 200.

## Multiplayer lobby cleanup and navigation (2026-11-24)

- Removed all waiting test rooms from the local PostgreSQL database while preserving game session records.
- Added a `로비로 나가기` button inside a joined game room.
- The button sends the room leave event, closes the WebSocket, and reloads the lobby room list.
- Frontend build passed and both development servers remain running.

## Multiplayer room game selection and automatic cleanup (2026-11-24)

- Added game selection when creating a room: Blackjack, Omok, Tic-Tac-Toe, and Seotda.
- When the last participant leaves, the waiting room is deleted automatically.
- If the host leaves while others remain, the earliest remaining participant becomes host.
- Backend build passed and the server restarted successfully on port 3000.

## Multiplayer blackjack implementation (2026-11-24)

- Added a multiplayer blackjack engine with separate player hands, turn order, dealer resolution, and per-player results.
- When all blackjack room participants are ready, the Backend creates a multiplayer session and broadcasts `session.started`.
- HIT and STAND actions are validated by the active player and synchronized through WebSocket `session.updated` events.
- Added the multiplayer blackjack table screen and live action controls in Frontend.
- Frontend and Backend builds passed; Backend restarted successfully on port 3000.
- Fixed Lobby WebSocket cleanup when switching into the multiplayer game screen.
- During an active multiplayer game, navigation and room leave actions are disabled.
- After the game ends, the user can return to the game room without leaving the room.
- Returning to the game room reconnects to the existing room state.
- Fixed multiplayer game WebSocket reconnection: existing room participants are now allowed to reconnect even when the room is full.
- Suppressed stale WebSocket error messages from intentionally closed connections.
- Multiplayer result text now identifies the winning player, dealer victory, or draw consistently for every player.
- Corrected multiplayer blackjack resolution so each player is evaluated independently against the dealer.
- Dealer's second card is hidden during player turns in both single and multiplayer; it is revealed when the dealer phase begins.
- Dealer draws while the total is below 17 and stops at 17 or higher.
- Single-player blackjack now moves to the dealer phase immediately after either HIT or STAND.
- Game completion now creates `GameResult` and user-specific `GameRecord` entries for single and multiplayer blackjack.
- Multiplayer results are stored independently as WIN, LOSS, or DRAW for each participant.
- Backfilled 15 previously finished blackjack sessions, producing 15 results and 19 user records.
- Restricted record creation to multiplayer sessions only.
- Removed 11 existing single-player records; current database count is 0 single-player records and 8 multiplayer records.

## Render Backend deployment preparation (2026-11-24)

- Added root `render.yaml` for the monorepo Backend Web Service.
- Configured Prisma Client generation, production migration deployment, Backend build, start command, and `/api/health` health check.
- Marked database, CORS, and Google OAuth values as Render environment variables; JWT secret is generated by Render.
- GitHub remote repository and Render service connection still require user account authorization.
- Lobby room list refreshes every 2 seconds and reflects room changes without a manual browser refresh.
- WebSocket disconnect cleanup removes abandoned participants and deletes rooms when no participants remain, with a 1-second reconnect grace period.
- Current view, active session, and game-room ID are persisted so browser refresh restores the same screen.
- 인증: JWT
- 테스트: Jest

## 생성된 문서

- `architecture-module-view.md`
  - Layered + Decomposition 기반 Module View
  - PlantUML 컴포넌트 다이어그램
  - 계층별 모듈, 의존성 규칙, 요구사항 매핑
- `technology-stack.md`
  - Frontend, Backend, Database 구현 기술 정의
  - 기술 선택 근거와 테스트 방향
- `operating-environment.md`
  - 무료 호스팅 서비스와 운영 환경 정의
  - 무료 플랜 제한 및 환경 변수 정의
- `deployment-view.md`
  - UML Deployment Diagram
  - 배치 노드, 통신 연결, 런타임 데이터 흐름
- `architecture-deployment.md`
  - 기술 스택, 개발 환경, 프로젝트 폴더 구조
  - 운영 환경과 UML Deployment View 통합

## 디렉토리 구성 진행 결과

- 기존 설계·요구사항 파일은 `project-docs`에 보관했다.
- `apps/web`과 `apps/server`를 생성했다.
- `packages/shared-types`와 `packages/eslint-config`를 생성했다.
- `prisma`, `tests`, `docs` 디렉토리를 생성했다.
- 아직 package.json, TypeScript 설정, 애플리케이션 소스 파일은 생성하지 않았다.

## 기본 설정 진행 결과

- npm Workspaces 루트 설정을 생성했다.
- Frontend React·Vite 기본 진입점을 생성했다.
- Backend NestJS 기본 진입점을 생성했다.
- Prisma 기본 스키마와 공유 타입 패키지를 생성했다.
- `.env.example`, `.gitignore`, `README.md`를 생성했다.
- npm 의존성을 설치하고 `package-lock.json`을 생성했다.
- Frontend production build를 성공적으로 확인했다.
- Backend production build를 성공적으로 확인했다.
- Frontend `http://127.0.0.1:5173/` 응답 상태 200을 확인했다.
- Backend `GET /api/health` 응답 상태 200을 확인했다.
- NestJS watch 모드는 Windows 프로세스 권한 오류가 있어 일반 실행 방식으로 검증했다.

## 데이터베이스 연결 진행 결과

- 로컬 PostgreSQL 서비스에 `postgres` 사용자로 접속했다.
- `tableplay` 데이터베이스를 생성하고 접속을 확인했다.
- Prisma Client와 Prisma CLI를 6.19.3으로 고정했다.
- `.env`에 로컬 DATABASE_URL을 설정했다. `.env`는 Git에서 제외된다.
- `PrismaService`를 Backend에 추가했다.
- `GET /api/health/db`가 `{"status":"ok","database":"connected"}`를 반환하는 것을 확인했다.
- 아직 도메인 모델 테이블과 마이그레이션은 생성하지 않았다.

## 진행 방식

사용자는 각 단계를 확인하고 허락한 뒤 다음 단계로 진행하기를 원한다. 한 번에 하나의 단계만 수행한다.
