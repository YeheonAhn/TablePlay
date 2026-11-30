-- Allow accounts created through Google OAuth to omit a local password.
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

-- Store Google's stable subject identifier for account linking.
ALTER TABLE "users" ADD COLUMN "google_id" VARCHAR(255);

CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");
