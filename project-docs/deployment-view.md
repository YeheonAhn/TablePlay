# TablePlay Deployment View

## 1. 개요

TablePlay는 무료 운영 환경을 기준으로 다음 서비스에 배치한다.

- Frontend: Cloudflare Pages Free
- Backend: Render Web Service Free
- Database: Neon PostgreSQL Free
- Source and deployment trigger: GitHub Free

## 2. UML Deployment Diagram

```plantuml
@startuml
title TablePlay Deployment View
left to right direction
skinparam componentStyle rectangle
skinparam shadowing false

node "User Device" as client {
  artifact "Web Browser" as browser
}

cloud "Cloudflare Pages Free" as cloudflare {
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
rest --> backend : internal call
websocket --> backend : internal call
backend --> database : PostgreSQL / Prisma

frontendSource --> cloudflare : automatic deployment
backendSource --> render : automatic deployment

note right of render
  Free plan limitation:
  idle service may sleep
  and first request may be delayed
end note

note right of neon
  Persistent data:
  users, rooms, sessions,
  actions, results, records
end note
@enduml
```

## 3. 배치 노드별 책임

| 배치 노드 | 배치 대상 | 책임 |
|---|---|---|
| User Device | Web Browser | TablePlay 접속, 화면 표시, 사용자 행동 입력 |
| Cloudflare Pages | React + Vite Build | 프론트엔드 정적 파일 제공 |
| Render Web Service | NestJS Backend | REST API, WebSocket, 게임 규칙 실행 |
| Neon PostgreSQL | TablePlay Database | 영구 데이터 저장 및 조회 |
| GitHub | Frontend·Backend Source | 소스 버전 관리와 자동 배포 트리거 |

## 4. 통신 연결

| 출발지 | 목적지 | 프로토콜 | 용도 |
|---|---|---|---|
| Browser | Cloudflare Pages | HTTPS | React 정적 파일 요청 |
| Browser | Render Backend | HTTPS | 회원, 게임, 방, 전적 REST API 요청 |
| Browser | Render Backend | WSS | 멀티플레이 게임 상태와 행동 전달 |
| Render Backend | Neon PostgreSQL | PostgreSQL over TLS | 사용자, 세션, 행동, 결과, 전적 저장 |
| GitHub | Cloudflare Pages | HTTPS webhook/build integration | Frontend 자동 배포 |
| GitHub | Render | HTTPS webhook/build integration | Backend 자동 배포 |

## 5. 런타임 데이터 흐름

```text
1. 사용자가 Browser에서 TablePlay 접속
2. Cloudflare Pages가 React 정적 파일 제공
3. Browser가 Render Backend에 REST API 요청
4. 멀티플레이 시작 시 Browser가 Backend와 WSS 연결
5. Backend가 게임 행동과 규칙을 검증
6. Backend가 게임 세션과 결과를 Neon PostgreSQL에 저장
7. Backend가 검증된 게임 상태를 참여자 Browser에 전달
```

## 6. 배치 및 운영 제약

- Render 로컬 파일 시스템에는 사용자 데이터나 게임 상태를 저장하지 않는다.
- 게임 세션, 게임 행동, 결과, 전적은 Neon PostgreSQL에 저장한다.
- Render 절전 후에도 게임 데이터를 복구할 수 있도록 서버 시작 시 DB에서 진행 중 세션을 조회할 수 있어야 한다.
- WebSocket 연결이 끊기면 클라이언트는 재연결하고, 서버는 DB에 저장된 세션 상태를 기준으로 복구한다.
- Database 접속 문자열과 JWT 비밀키는 배포 서비스의 환경 변수로 관리한다.
- 무료 플랜 한도 초과 시 서비스가 중단되거나 유료 전환이 필요할 수 있다.
