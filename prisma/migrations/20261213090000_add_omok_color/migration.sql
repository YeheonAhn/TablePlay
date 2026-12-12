CREATE TYPE "OmokColor" AS ENUM ('BLACK', 'WHITE');

ALTER TABLE "players"
ADD COLUMN "stone_color" "OmokColor";
