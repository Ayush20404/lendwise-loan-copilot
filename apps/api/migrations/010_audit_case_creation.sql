ALTER TABLE case_review_activities
  DROP CONSTRAINT case_review_activities_action_check;

ALTER TABLE case_review_activities
  ADD CONSTRAINT case_review_activities_action_check
    CHECK (action IN ('note_added', 'information_requested', 'escalated', 'task_completed', 'case_created'));
