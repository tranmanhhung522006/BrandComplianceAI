BEGIN;
ALTER TABLE "AssetVersion" ADD COLUMN "sha256" TEXT, ADD COLUMN "assignedCheckerId" INTEGER;
ALTER TABLE "ComplianceDocument" ADD COLUMN "sha256" TEXT;
ALTER TABLE "ScoringJob" ADD COLUMN "policySnapshot" JSONB, ADD COLUMN "inputTokens" INTEGER, ADD COLUMN "outputTokens" INTEGER, ADD COLUMN "actualModel" TEXT;
ALTER TABLE "AssetVersion" ADD CONSTRAINT "AssetVersion_assignedCheckerId_fkey" FOREIGN KEY ("assignedCheckerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "AssetVersion_assignedCheckerId_status_idx" ON "AssetVersion"("assignedCheckerId","status");
CREATE INDEX "ScoringJob_status_createdAt_idx" ON "ScoringJob"("status","createdAt");
CREATE TABLE "ReviewAnnotation" (
 "id" SERIAL PRIMARY KEY, "assetVersionId" INTEGER NOT NULL, "authorId" INTEGER NOT NULL,
 "x" DOUBLE PRECISION NOT NULL, "y" DOUBLE PRECISION NOT NULL, "body" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ReviewAnnotation_assetVersionId_fkey" FOREIGN KEY ("assetVersionId") REFERENCES "AssetVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "ReviewAnnotation_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "ReviewAnnotation_coordinate_check" CHECK ("x" BETWEEN 0 AND 1 AND "y" BETWEEN 0 AND 1)
);
CREATE INDEX "ReviewAnnotation_assetVersionId_createdAt_idx" ON "ReviewAnnotation"("assetVersionId","createdAt");
COMMIT;
