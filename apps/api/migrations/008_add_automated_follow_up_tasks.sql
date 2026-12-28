ALTER TABLE case_review_activities
  DROP CONSTRAINT case_review_activities_action_check;

ALTER TABLE case_review_activities
  ADD CONSTRAINT case_review_activities_action_check
    CHECK (action IN ('note_added', 'information_requested', 'escalated', 'task_completed'));

CREATE TABLE case_follow_up_tasks (
  id UUID PRIMARY KEY,
  loan_case_id TEXT NOT NULL REFERENCES loan_cases (id) ON DELETE CASCADE,
  source_activity_id UUID NOT NULL UNIQUE REFERENCES case_review_activities (id),
  task_type TEXT NOT NULL CHECK (task_type IN ('information_follow_up', 'escalation_review')),
  title VARCHAR(160) NOT NULL,
  details VARCHAR(2000) NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed')),
  due_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  CHECK ((status = 'open' AND completed_at IS NULL AND completed_by IS NULL)
      OR (status = 'completed' AND completed_at IS NOT NULL AND completed_by IS NOT NULL))
);

ALTER TABLE case_review_activities
  ADD COLUMN related_task_id UUID REFERENCES case_follow_up_tasks (id);

CREATE INDEX case_follow_up_tasks_case_status_due_idx
  ON case_follow_up_tasks (loan_case_id, status, due_at ASC);
