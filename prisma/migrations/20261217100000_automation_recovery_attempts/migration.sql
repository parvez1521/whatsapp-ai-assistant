ALTER TABLE public."AutomationExecution"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public."AutomationExecutionStep"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 1;
