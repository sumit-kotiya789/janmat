-- Vidhan Sabha seats: every election belongs to one seat, at most one upcoming-or-live election per seat,
-- and per-state freeze windows for the election-law silence period. Demo elections are reseeded by npm run seed.
-- DropIndex
DROP INDEX "Election_category_idx";

-- AlterTable
ALTER TABLE "Election" DROP COLUMN "category",
ADD COLUMN     "constituencyId" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "State" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameHi" TEXT NOT NULL,
    "frozenFrom" TIMESTAMP(3),
    "frozenUntil" TIMESTAMP(3),

    CONSTRAINT "State_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Constituency" (
    "id" TEXT NOT NULL,
    "stateId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameLocal" TEXT,
    "district" TEXT NOT NULL,
    "districtLocal" TEXT,
    "search" TEXT NOT NULL,

    CONSTRAINT "Constituency_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "State_code_key" ON "State"("code");

-- CreateIndex
CREATE UNIQUE INDEX "State_slug_key" ON "State"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Constituency_stateId_number_key" ON "Constituency"("stateId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Constituency_stateId_slug_key" ON "Constituency"("stateId", "slug");

-- CreateIndex
CREATE INDEX "Election_constituencyId_status_idx" ON "Election"("constituencyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Election_one_active_per_seat" ON "Election"("constituencyId") WHERE (status IN ('APPROVED', 'LIVE'));

-- AddForeignKey
ALTER TABLE "Election" ADD CONSTRAINT "Election_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "Constituency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Constituency" ADD CONSTRAINT "Constituency_stateId_fkey" FOREIGN KEY ("stateId") REFERENCES "State"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

