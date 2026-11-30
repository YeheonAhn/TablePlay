-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "GameType" AS ENUM ('OMOK', 'TIC_TAC_TOE', 'BLACKJACK', 'SEOTDA');

-- CreateEnum
CREATE TYPE "PlayMode" AS ENUM ('SINGLE', 'MULTI');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('WAITING', 'PLAYING', 'CLOSED');

-- CreateEnum
CREATE TYPE "GameStatus" AS ENUM ('WAITING', 'PLAYING', 'FINISHED');

-- CreateEnum
CREATE TYPE "PlayerType" AS ENUM ('USER', 'COMPUTER');

-- CreateEnum
CREATE TYPE "GameOutcome" AS ENUM ('WIN', 'LOSS', 'DRAW');

-- CreateTable
CREATE TABLE "users" (
    "user_id" UUID NOT NULL,
    "nickname" VARCHAR(50) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "account_status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "game_rooms" (
    "room_id" UUID NOT NULL,
    "room_name" VARCHAR(100) NOT NULL,
    "password_hash" VARCHAR(255),
    "game_type" "GameType" NOT NULL,
    "room_status" "RoomStatus" NOT NULL DEFAULT 'WAITING',
    "max_capacity" INTEGER NOT NULL DEFAULT 2,
    "host_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_rooms_pkey" PRIMARY KEY ("room_id")
);

-- CreateTable
CREATE TABLE "room_participants" (
    "participant_id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_ready" BOOLEAN NOT NULL DEFAULT false,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_participants_pkey" PRIMARY KEY ("participant_id")
);

-- CreateTable
CREATE TABLE "game_sessions" (
    "session_id" UUID NOT NULL,
    "room_id" UUID,
    "game_type" "GameType" NOT NULL,
    "play_mode" "PlayMode" NOT NULL,
    "game_status" "GameStatus" NOT NULL DEFAULT 'WAITING',
    "current_turn" INTEGER,
    "state" JSONB NOT NULL DEFAULT '{}',
    "start_time" TIMESTAMP(3),
    "end_time" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "game_sessions_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "players" (
    "player_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "user_id" UUID,
    "player_type" "PlayerType" NOT NULL,
    "turn_order" INTEGER NOT NULL,

    CONSTRAINT "players_pkey" PRIMARY KEY ("player_id")
);

-- CreateTable
CREATE TABLE "game_actions" (
    "action_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "action_type" VARCHAR(50) NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "action_order" INTEGER NOT NULL,
    "is_valid" BOOLEAN NOT NULL,
    "performed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_actions_pkey" PRIMARY KEY ("action_id")
);

-- CreateTable
CREATE TABLE "game_results" (
    "result_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "winner_player_id" UUID,
    "is_draw" BOOLEAN NOT NULL DEFAULT false,
    "ended_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_results_pkey" PRIMARY KEY ("result_id")
);

-- CreateTable
CREATE TABLE "game_records" (
    "record_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_id" UUID,
    "game_type" "GameType" NOT NULL,
    "play_mode" "PlayMode" NOT NULL,
    "outcome" "GameOutcome" NOT NULL,
    "played_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_records_pkey" PRIMARY KEY ("record_id")
);

-- CreateTable
CREATE TABLE "rule_guides" (
    "rule_guide_id" UUID NOT NULL,
    "game_type" "GameType" NOT NULL,
    "basic_rule" TEXT NOT NULL,
    "win_condition" TEXT NOT NULL,
    "available_actions" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "rule_guides_pkey" PRIMARY KEY ("rule_guide_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "game_rooms_game_type_room_status_idx" ON "game_rooms"("game_type", "room_status");

-- CreateIndex
CREATE UNIQUE INDEX "room_participants_room_id_user_id_key" ON "room_participants"("room_id", "user_id");

-- CreateIndex
CREATE INDEX "game_sessions_game_status_updated_at_idx" ON "game_sessions"("game_status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "players_session_id_turn_order_key" ON "players"("session_id", "turn_order");

-- CreateIndex
CREATE UNIQUE INDEX "game_actions_session_id_action_order_key" ON "game_actions"("session_id", "action_order");

-- CreateIndex
CREATE UNIQUE INDEX "game_results_session_id_key" ON "game_results"("session_id");

-- CreateIndex
CREATE INDEX "game_records_user_id_game_type_played_at_idx" ON "game_records"("user_id", "game_type", "played_at");

-- CreateIndex
CREATE UNIQUE INDEX "rule_guides_game_type_key" ON "rule_guides"("game_type");

-- AddForeignKey
ALTER TABLE "game_rooms" ADD CONSTRAINT "game_rooms_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_participants" ADD CONSTRAINT "room_participants_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "game_rooms"("room_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "room_participants" ADD CONSTRAINT "room_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_sessions" ADD CONSTRAINT "game_sessions_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "game_rooms"("room_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("session_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_actions" ADD CONSTRAINT "game_actions_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("session_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_actions" ADD CONSTRAINT "game_actions_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("player_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("session_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_winner_player_id_fkey" FOREIGN KEY ("winner_player_id") REFERENCES "players"("player_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_records" ADD CONSTRAINT "game_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_records" ADD CONSTRAINT "game_records_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "game_sessions"("session_id") ON DELETE SET NULL ON UPDATE CASCADE;
