-- Initial TindEarn schema. Money is integer paise; timestamps are ISO 8601 UTC.

CREATE TABLE "User" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "mobile" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "role" TEXT NOT NULL CHECK ("role" IN ('STUDENT','BUSINESS','ADMIN')),
  "isDemo" BOOLEAN NOT NULL DEFAULT 0,
  "suspended" BOOLEAN NOT NULL DEFAULT 0,
  "notificationsEnabled" BOOLEAN NOT NULL DEFAULT 1,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" DATETIME NOT NULL
);

CREATE TABLE "Session" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tokenHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "StudentProfile" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "city" TEXT NOT NULL DEFAULT 'Jaipur',
  "college" TEXT,
  "collegeEmail" TEXT,
  "bio" TEXT NOT NULL DEFAULT '',
  "avatar" TEXT NOT NULL DEFAULT 'TE',
  "eligibleAdult" BOOLEAN NOT NULL,
  "guardEnabled" BOOLEAN NOT NULL DEFAULT 1,
  "preferences" JSONB NOT NULL DEFAULT '[]',
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "BusinessProfile" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "verification" TEXT NOT NULL DEFAULT 'PENDING',
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Skill" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL
);

CREATE TABLE "UserSkill" (
  "userId" TEXT NOT NULL,
  "skillId" TEXT NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("skillId") REFERENCES "Skill" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("userId", "skillId")
);

CREATE TABLE "PortfolioItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "url" TEXT,
  "storageKey" TEXT,
  "mimeType" TEXT,
  "originalName" TEXT,
  "bytes" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" DATETIME NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AvailabilityBlock" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "day" INTEGER NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK ("day" BETWEEN 0 AND 6),
  CHECK ("startMinute" BETWEEN 0 AND 1439),
  CHECK ("endMinute" BETWEEN 0 AND 1439)
);

CREATE TABLE "AcademicSchedule" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "day" INTEGER NOT NULL,
  "startMinute" INTEGER NOT NULL,
  "endMinute" INTEGER NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CHECK ("day" BETWEEN 0 AND 6),
  CHECK ("startMinute" BETWEEN 0 AND 1439),
  CHECK ("endMinute" BETWEEN 0 AND 1439)
);

CREATE TABLE "Shift" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "businessId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "venue" TEXT NOT NULL,
  "city" TEXT NOT NULL DEFAULT 'Jaipur',
  "latitude" REAL,
  "longitude" REAL,
  "startsAt" DATETIME NOT NULL,
  "endsAt" DATETIME NOT NULL,
  "deadline" DATETIME NOT NULL,
  "baseRatePaise" INTEGER NOT NULL,
  "ratePaise" INTEGER NOT NULL,
  "surge" BOOLEAN NOT NULL DEFAULT 0,
  "capacity" INTEGER NOT NULL,
  "acceptedCount" INTEGER NOT NULL DEFAULT 0,
  "safety" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN' CHECK ("status" IN ('OPEN','CLOSED','CANCELLED','REMOVED')),
  "isDemo" BOOLEAN NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" DATETIME NOT NULL,
  FOREIGN KEY ("businessId") REFERENCES "BusinessProfile" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ("baseRatePaise" > 0),
  CHECK ("ratePaise" > 0),
  CHECK ("capacity" > 0),
  CHECK ("acceptedCount" >= 0 AND "acceptedCount" <= "capacity"),
  CHECK ("endsAt" > "startsAt")
);

CREATE TABLE "ShiftSkill" (
  "shiftId" TEXT NOT NULL,
  "skillId" TEXT NOT NULL,
  FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("skillId") REFERENCES "Skill" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  PRIMARY KEY ("shiftId", "skillId")
);

CREATE TABLE "Application" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'APPLIED' CHECK ("status" IN ('APPLIED','ACCEPTED','REJECTED','WITHDRAWN','CANCELLED','IN_PROGRESS','AWAITING_CONFIRMATION','COMPLETED','DISPUTED')),
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updatedAt" DATETIME NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "SavedShift" (
  "userId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("userId", "shiftId")
);

CREATE TABLE "PassedShift" (
  "userId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("userId", "shiftId")
);

CREATE TABLE "Conversation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ConversationParticipant" (
  "conversationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "lastReadAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "blocked" BOOLEAN NOT NULL DEFAULT 0,
  FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY ("conversationId", "userId")
);

CREATE TABLE "Message" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "conversationId" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "CheckIn" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "distanceMetres" REAL NOT NULL,
  "accuracyMetres" REAL NOT NULL,
  "demo" BOOLEAN NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ShiftOtp" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "hash" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "consumedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ShiftSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "startedAt" DATETIME NOT NULL,
  "endedAt" DATETIME,
  "demoSeconds" INTEGER NOT NULL DEFAULT 0,
  "approvedSeconds" INTEGER,
  "earningsPaise" INTEGER,
  "feePaise" INTEGER,
  "settledAt" DATETIME,
  FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ("demoSeconds" >= 0),
  CHECK ("approvedSeconds" IS NULL OR "approvedSeconds" >= 0)
);

CREATE TABLE "Wallet" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "balancePaise" INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ("balancePaise" >= 0)
);

CREATE TABLE "LedgerTransaction" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "walletId" TEXT NOT NULL,
  "type" TEXT NOT NULL CHECK ("type" IN ('SHIFT_EARNINGS','EMPLOYER_FUNDING','PLATFORM_FEE','WITHDRAWAL','REFUND','DISPUTE_ADJUSTMENT')),
  "amountPaise" INTEGER NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("walletId") REFERENCES "Wallet" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Withdrawal" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "walletId" TEXT NOT NULL,
  "amountPaise" INTEGER NOT NULL,
  "reference" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SIMULATED',
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("walletId") REFERENCES "Wallet" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ("amountPaise" > 0)
);

CREATE TABLE "Notification" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "event" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "href" TEXT NOT NULL,
  "readAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Rating" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "comment" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("authorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("subjectId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK ("score" BETWEEN 1 AND 5)
);

CREATE TABLE "Report" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "shiftId" TEXT,
  "conversationId" TEXT,
  "subjectUserId" TEXT,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolution" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("shiftId") REFERENCES "Shift" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("conversationId") REFERENCES "Conversation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Dispute" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "applicationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "previousStatus" TEXT NOT NULL CHECK ("previousStatus" IN ('APPLIED','ACCEPTED','REJECTED','WITHDRAWN','CANCELLED','IN_PROGRESS','AWAITING_CONFIRMATION','COMPLETED','DISPUTED')),
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolution" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("applicationId") REFERENCES "Application" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "PlatformSettings" (
  "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'platform',
  "commissionBps" INTEGER NOT NULL DEFAULT 1000,
  "matchingWeights" JSONB NOT NULL DEFAULT '{"skills":50,"schedule":25,"location":15,"category":10}',
  "categories" JSONB NOT NULL DEFAULT '["Media","Technology","Design","Events","Hospitality","Sports","Marketing","Education","Administration"]',
  "updatedAt" DATETIME NOT NULL,
  CHECK ("commissionBps" BETWEEN 0 AND 3000)
);

CREATE TABLE "AuditLog" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY ("actorId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "RateLimit" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "count" INTEGER NOT NULL DEFAULT 1,
  "resetsAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "User_email_unique" ON "User" ("email");
CREATE INDEX "User_role_suspended_index" ON "User" ("role", "suspended");
CREATE UNIQUE INDEX "Session_tokenHash_unique" ON "Session" ("tokenHash");
CREATE INDEX IF NOT EXISTS "Session_userId_fk" ON "Session" ("userId");
CREATE INDEX "Session_userId_expiresAt_index" ON "Session" ("userId", "expiresAt");
CREATE UNIQUE INDEX "StudentProfile_userId_unique" ON "StudentProfile" ("userId");
CREATE INDEX IF NOT EXISTS "StudentProfile_userId_fk" ON "StudentProfile" ("userId");
CREATE UNIQUE INDEX "BusinessProfile_userId_unique" ON "BusinessProfile" ("userId");
CREATE INDEX IF NOT EXISTS "BusinessProfile_userId_fk" ON "BusinessProfile" ("userId");
CREATE UNIQUE INDEX "Skill_name_unique" ON "Skill" ("name");
CREATE INDEX "Skill_category_index" ON "Skill" ("category");
CREATE INDEX IF NOT EXISTS "UserSkill_userId_fk" ON "UserSkill" ("userId");
CREATE INDEX IF NOT EXISTS "UserSkill_skillId_fk" ON "UserSkill" ("skillId");
CREATE INDEX IF NOT EXISTS "PortfolioItem_userId_fk" ON "PortfolioItem" ("userId");
CREATE INDEX "PortfolioItem_userId_index" ON "PortfolioItem" ("userId");
CREATE INDEX IF NOT EXISTS "AvailabilityBlock_userId_fk" ON "AvailabilityBlock" ("userId");
CREATE INDEX "AvailabilityBlock_userIdday_index" ON "AvailabilityBlock" ("userId", "day");
CREATE INDEX IF NOT EXISTS "AcademicSchedule_userId_fk" ON "AcademicSchedule" ("userId");
CREATE INDEX "AcademicSchedule_userIdday_index" ON "AcademicSchedule" ("userId", "day");
CREATE INDEX IF NOT EXISTS "Shift_businessId_fk" ON "Shift" ("businessId");
CREATE INDEX "Shift_status_startsAt_deadline_index" ON "Shift" ("status", "startsAt", "deadline");
CREATE INDEX "Shift_businessId_status_index" ON "Shift" ("businessId", "status");
CREATE INDEX IF NOT EXISTS "ShiftSkill_shiftId_fk" ON "ShiftSkill" ("shiftId");
CREATE INDEX IF NOT EXISTS "ShiftSkill_skillId_fk" ON "ShiftSkill" ("skillId");
CREATE INDEX IF NOT EXISTS "Application_userId_fk" ON "Application" ("userId");
CREATE INDEX IF NOT EXISTS "Application_shiftId_fk" ON "Application" ("shiftId");
CREATE UNIQUE INDEX "Application_userIdshiftId_unique" ON "Application" ("userId", "shiftId");
CREATE INDEX "Application_shiftIdstatus_index" ON "Application" ("shiftId", "status");
CREATE INDEX "Application_userIdstatus_index" ON "Application" ("userId", "status");
CREATE INDEX IF NOT EXISTS "SavedShift_userId_fk" ON "SavedShift" ("userId");
CREATE INDEX IF NOT EXISTS "SavedShift_shiftId_fk" ON "SavedShift" ("shiftId");
CREATE INDEX IF NOT EXISTS "PassedShift_userId_fk" ON "PassedShift" ("userId");
CREATE INDEX IF NOT EXISTS "PassedShift_shiftId_fk" ON "PassedShift" ("shiftId");
CREATE UNIQUE INDEX "Conversation_applicationId_unique" ON "Conversation" ("applicationId");
CREATE INDEX IF NOT EXISTS "Conversation_applicationId_fk" ON "Conversation" ("applicationId");
CREATE INDEX IF NOT EXISTS "ConversationParticipant_conversationId_fk" ON "ConversationParticipant" ("conversationId");
CREATE INDEX IF NOT EXISTS "ConversationParticipant_userId_fk" ON "ConversationParticipant" ("userId");
CREATE INDEX "ConversationParticipant_userId_index" ON "ConversationParticipant" ("userId");
CREATE INDEX IF NOT EXISTS "Message_conversationId_fk" ON "Message" ("conversationId");
CREATE INDEX IF NOT EXISTS "Message_senderId_fk" ON "Message" ("senderId");
CREATE INDEX "Message_conversationIdcreatedAt_index" ON "Message" ("conversationId", "createdAt");
CREATE UNIQUE INDEX "CheckIn_applicationId_unique" ON "CheckIn" ("applicationId");
CREATE INDEX IF NOT EXISTS "CheckIn_applicationId_fk" ON "CheckIn" ("applicationId");
CREATE UNIQUE INDEX "ShiftOtp_applicationId_unique" ON "ShiftOtp" ("applicationId");
CREATE INDEX IF NOT EXISTS "ShiftOtp_applicationId_fk" ON "ShiftOtp" ("applicationId");
CREATE UNIQUE INDEX "ShiftSession_applicationId_unique" ON "ShiftSession" ("applicationId");
CREATE INDEX IF NOT EXISTS "ShiftSession_applicationId_fk" ON "ShiftSession" ("applicationId");
CREATE UNIQUE INDEX "Wallet_userId_unique" ON "Wallet" ("userId");
CREATE INDEX IF NOT EXISTS "Wallet_userId_fk" ON "Wallet" ("userId");
CREATE UNIQUE INDEX "LedgerTransaction_idempotencyKey_unique" ON "LedgerTransaction" ("idempotencyKey");
CREATE INDEX IF NOT EXISTS "LedgerTransaction_walletId_fk" ON "LedgerTransaction" ("walletId");
CREATE INDEX "LedgerTransaction_walletIdcreatedAt_index" ON "LedgerTransaction" ("walletId", "createdAt");
CREATE INDEX "LedgerTransaction_typecreatedAt_index" ON "LedgerTransaction" ("type", "createdAt");
CREATE UNIQUE INDEX "Withdrawal_reference_unique" ON "Withdrawal" ("reference");
CREATE UNIQUE INDEX "Withdrawal_idempotencyKey_unique" ON "Withdrawal" ("idempotencyKey");
CREATE INDEX IF NOT EXISTS "Withdrawal_walletId_fk" ON "Withdrawal" ("walletId");
CREATE INDEX "Withdrawal_walletId_index" ON "Withdrawal" ("walletId");
CREATE INDEX IF NOT EXISTS "Notification_userId_fk" ON "Notification" ("userId");
CREATE INDEX "Notification_userIdreadAtcreatedAt_index" ON "Notification" ("userId", "readAt", "createdAt");
CREATE INDEX IF NOT EXISTS "Rating_applicationId_fk" ON "Rating" ("applicationId");
CREATE INDEX IF NOT EXISTS "Rating_authorId_fk" ON "Rating" ("authorId");
CREATE INDEX IF NOT EXISTS "Rating_subjectId_fk" ON "Rating" ("subjectId");
CREATE UNIQUE INDEX "Rating_applicationIdauthorId_unique" ON "Rating" ("applicationId", "authorId");
CREATE INDEX IF NOT EXISTS "Report_userId_fk" ON "Report" ("userId");
CREATE INDEX IF NOT EXISTS "Report_shiftId_fk" ON "Report" ("shiftId");
CREATE INDEX IF NOT EXISTS "Report_conversationId_fk" ON "Report" ("conversationId");
CREATE INDEX "Report_statuscreatedAt_index" ON "Report" ("status", "createdAt");
CREATE INDEX IF NOT EXISTS "Dispute_applicationId_fk" ON "Dispute" ("applicationId");
CREATE INDEX IF NOT EXISTS "Dispute_userId_fk" ON "Dispute" ("userId");
CREATE INDEX "Dispute_status_index" ON "Dispute" ("status");
CREATE INDEX IF NOT EXISTS "AuditLog_actorId_fk" ON "AuditLog" ("actorId");
CREATE INDEX "AuditLog_createdAt_index" ON "AuditLog" ("createdAt");

-- Financial history is append-only. Maintenance reset is a local CLI operation.
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON LedgerTransaction BEGIN SELECT RAISE(ABORT, 'Ledger history is immutable'); END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON LedgerTransaction BEGIN SELECT RAISE(ABORT, 'Ledger history is immutable'); END;
