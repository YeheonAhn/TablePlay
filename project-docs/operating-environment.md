# TablePlay 운영 환경 정의

## 1. 운영 목표

TablePlay를 별도 서버 비용 없이 운영할 수 있도록 각 구성 요소의 무료 플랜을 사용한다.
무료 플랜의 사용량 제한과 절전 정책을 고려하여, 영구 데이터는 외부 관리형 데이터베이스에 저장하고 서버 로컬 파일에는 의존하지 않는다.

## 2. 운영 환경 구성


| 구성 요소    | 호스팅 서비스                 | 배포 대상              | 역할                     |
| -------- | ----------------------- | ------------------ | ---------------------- |
| Frontend | Cloudflare Pages Free   | React + Vite 빌드 파일 | 정적 웹 화면 제공             |
| Backend  | Render Web Service Free | NestJS 애플리케이션      | REST API와 WebSocket 제공 |
| Database | Neon PostgreSQL Free    | PostgreSQL 데이터베이스  | 사용자·방·게임 상태·전적 저장      |
| 소스 관리    | GitHub Free             | 소스 코드와 배포 연동       | 버전 관리 및 자동 배포 트리거      |


## 3. Frontend 운영 환경

### Cloudflare Pages Free

- React와 Vite의 빌드 결과를 정적 파일로 배포한다.
- 브라우저에서 접속할 수 있는 웹 주소를 제공한다.
- Backend API 주소와 WebSocket 주소를 환경 변수로 설정한다.
- GitHub 저장소와 연결하여 프론트엔드 변경 시 자동 배포한다.

```text
GitHub Repository
        │
        ▼
Cloudflare Pages
        │
        ▼
React 정적 파일
```

## 4. Backend 운영 환경

### Render Web Service Free

- NestJS 애플리케이션을 Node.js 서비스로 배포한다.
- REST API와 WebSocket 엔드포인트를 같은 서비스에서 제공한다.
- HTTPS 연결을 사용한다.
- GitHub 저장소와 연결하여 백엔드 변경 시 자동 배포한다.
- 데이터베이스 연결 문자열과 JWT 비밀키는 Render 환경 변수로 관리한다.

### 무료 플랜 제한 대응

- 15분 동안 요청이 없으면 서비스가 절전 상태가 될 수 있다.
- 절전 후 첫 요청 또는 WebSocket 연결에서 기동 지연이 발생할 수 있다.
- 로컬 파일 시스템은 영구 저장소로 사용하지 않는다.
- 게임 상태, 게임 행동, 사용자 정보, 전적은 Neon PostgreSQL에 저장한다.
- WebSocket 연결이 끊어지면 클라이언트가 재연결하도록 구현한다.

## 5. Database 운영 환경

### Neon PostgreSQL Free

- TablePlay의 PostgreSQL 데이터베이스를 관리형 서비스로 운영한다.
- Prisma를 통해 NestJS Backend에서 접근한다.
- 다음 데이터를 영구 저장한다.

```text
User
GameRoom
RoomParticipant
GameSession
GameAction
GameResult
GameRecord
```

- 무료 플랜의 컴퓨트 시간, 저장 공간, 네트워크 전송량 제한을 초과하지 않도록 사용량을 확인한다.
- 데이터베이스 접속 정보는 Backend 환경 변수로만 관리한다.

## 6. 환경 변수

### Frontend

```text
VITE_API_BASE_URL
VITE_WS_BASE_URL
```

### Backend

```text
DATABASE_URL
JWT_SECRET
FRONTEND_ORIGIN
PORT
```

비밀 값은 GitHub 소스 코드에 저장하지 않는다.

## 7. 제한

- Render Backend의 절전으로 첫 접속이나 재연결이 지연될 수 있다.
- 무료 플랜은 고가용성, 상시 실행, 성능 보장을 제공하지 않는다.
- 개인 도메인을 구매하거나 무료 한도를 초과하면 별도 비용이 발생할 수 있다.

## 8. 서비스 주소 예시

```text
Frontend: https://tableplay.pages.dev
Backend:  https://tableplay-api.onrender.com
Database: Neon에서 제공하는 비공개 PostgreSQL 연결 주소
```

Frontend와 Backend의 실제 주소는 서비스 생성 후 발급된 주소로 환경 변수에 반영한다.