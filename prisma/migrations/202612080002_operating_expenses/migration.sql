-- Recorded operating costs stay separate from wallet movements and planning reserves.
CREATE TABLE "OperatingExpense" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('FIXED','VARIABLE')),
  "amountPaise" INTEGER NOT NULL CHECK ("amountPaise" > 0),
  "incurredAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "OperatingExpense_incurredAt_idx" ON "OperatingExpense" ("incurredAt");
CREATE INDEX "OperatingExpense_actorId_idx" ON "OperatingExpense" ("actorId");
