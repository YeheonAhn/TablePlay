CREATE TABLE "seotda_bankroll" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "single_ai_points" INTEGER NOT NULL DEFAULT 10000,
    CONSTRAINT "seotda_bankroll_pkey" PRIMARY KEY ("id")
);

INSERT INTO "seotda_bankroll" ("id", "single_ai_points")
VALUES (1, 10000)
ON CONFLICT ("id") DO NOTHING;
