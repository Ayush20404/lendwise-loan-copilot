"use client";

import { FormEvent, useEffect, useState } from "react";

type ActivityAction = "note_added" | "information_requested" | "escalated" | "task_completed" | "case_created";

interface CaseReviewActivity {
  id: string;
  actorName: string;
  action: ActivityAction;
  note: string;
  createdAt: string;
}

interface CaseFollowUpTask {
  id: string;
  taskType: "information_follow_up" | "escalation_review";
  title: string;
  details: string;
  status: "open" | "completed";
  dueAt: string;
  createdAt: string;
  completedAt: string | null;
}

const actionLabels: Record<ActivityAction, string> = {
  note_added: "Review note",
  information_requested: "Information requested",
  escalated: "Escalated for review",
  task_completed: "Follow-up task completed",
  case_created: "Loan case created"
};

const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short"
});

export default function ReviewActivity({ caseId, canReview }: { caseId: string; canReview: boolean }) {
  const [activities, setActivities] = useState<CaseReviewActivity[]>([]);
  const [tasks, setTasks] = useState<CaseFollowUpTask[]>([]);
  const [action, setAction] = useState<ActivityAction>("note_added");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/activities`, { cache: "no-store" }),
      fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/follow-up-tasks`, { cache: "no-store" })
    ])
      .then(async ([activityResponse, taskResponse]) => {
        const [activityResult, taskResult] = await Promise.all([
          activityResponse.json() as Promise<{ data?: CaseReviewActivity[]; error?: string }>,
          taskResponse.json() as Promise<{ data?: CaseFollowUpTask[]; error?: string }>
        ]);
        if (!activityResponse.ok || !activityResult.data) throw new Error(activityResult.error ?? "Review activity could not be loaded.");
        if (!taskResponse.ok || !taskResult.data) throw new Error(taskResult.error ?? "Follow-up tasks could not be loaded.");
        if (active) {
          setActivities(activityResult.data);
          setTasks(taskResult.data);
        }
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Review activity could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [caseId]);

  async function addActivity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note })
      });
      const result = await response.json() as {
        data?: CaseReviewActivity;
        automation?: { createdTask?: CaseFollowUpTask } | null;
        error?: string;
      };
      if (!response.ok || !result.data) throw new Error(result.error ?? "The activity could not be saved.");
      setActivities((current) => [result.data!, ...current].slice(0, 50));
      if (result.automation?.createdTask) setTasks((current) => [result.automation!.createdTask!, ...current]);
      setNote("");
      setMessage(result.automation?.createdTask
        ? `Activity saved. A follow-up task was created, due ${dateTime.format(new Date(result.automation.createdTask.dueAt))}.`
        : "Activity saved to this case.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The activity could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function completeTask(taskId: string) {
    setCompletingTaskId(taskId);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/follow-up-tasks/${encodeURIComponent(taskId)}/complete`, {
        method: "POST"
      });
      const result = await response.json() as { data?: CaseFollowUpTask; auditActivity?: CaseReviewActivity | null; error?: string };
      if (!response.ok || !result.data) throw new Error(result.error ?? "The follow-up task could not be completed.");
      setTasks((current) => current.map((task) => task.id === result.data!.id ? result.data! : task));
      if (result.auditActivity) setActivities((current) => [result.auditActivity!, ...current].slice(0, 50));
      setMessage("Task completed and recorded in the activity log.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The follow-up task could not be completed.");
    } finally {
      setCompletingTaskId(null);
    }
  }

  return (
    <section className="detail-card review-activity-card" id="activity">
      <div className="detail-card-heading">
        <div><h2>Review activity</h2><p>Record reviewer actions with a timestamp for this case</p></div>
        <span className="detail-badge">Audit trail</span>
      </div>
      <div className="activity-boundary"><strong>Human workflow only</strong><span>These entries document review activity. They do not approve or decline the application or change its lending status.</span></div>
      {canReview && <form className="activity-form" onSubmit={addActivity}>
        <label htmlFor="review-activity-action">Activity type</label>
        <select id="review-activity-action" value={action} onChange={(event) => setAction(event.target.value as ActivityAction)}>
          <option value="note_added">Review note</option>
          <option value="information_requested">Information requested</option>
          <option value="escalated">Escalated for review</option>
        </select>
        <label htmlFor="review-activity-note">Details</label>
        <textarea id="review-activity-note" value={note} onChange={(event) => setNote(event.target.value)} minLength={2} maxLength={2000} required placeholder="Write a concise note for the case record." />
        <div className="activity-form-footer"><span>Saved with the demo reviewer identity</span><button className="primary-button" type="submit" disabled={busy}>{busy ? "Saving…" : "Add to activity log"}</button></div>
        {message && <p className="activity-message" role="status">{message}</p>}
        {error && <p className="activity-error" role="alert">{error}</p>}
      </form>}
      <div className="follow-up-queue">
        <div className="follow-up-heading"><h3>Automated follow-up queue</h3><span>{tasks.filter((task) => task.status === "open").length} open</span></div>
        {loading ? <p className="activity-empty">Loading follow-up tasks…</p> : tasks.length === 0 ? <p className="activity-empty">Information requests and escalations will create follow-up tasks here.</p> : tasks.map((task) => (
          <article className={`follow-up-task follow-up-${task.status}`} key={task.id}>
            <div className="follow-up-task-copy"><div className="activity-item-meta"><strong>{task.title}</strong><span>{task.status === "open" ? `Due ${dateTime.format(new Date(task.dueAt))}` : `Completed ${dateTime.format(new Date(task.completedAt ?? task.createdAt))}`}</span></div><p>{task.details}</p></div>
            {canReview && task.status === "open" && <button className="secondary-button" type="button" disabled={completingTaskId !== null} onClick={() => completeTask(task.id)}>{completingTaskId === task.id ? "Saving…" : "Mark complete"}</button>}
          </article>
        ))}
      </div>
      <div className="activity-list" aria-live="polite">
        {loading ? <p className="activity-empty">Loading case activity…</p> : activities.length === 0 ? <p className="activity-empty">No review activity recorded yet.</p> : activities.map((item) => (
          <article className="activity-item" key={item.id}>
            <div className="activity-item-meta"><strong>{actionLabels[item.action]}</strong><span>{item.actorName} · {dateTime.format(new Date(item.createdAt))}</span></div>
            <p>{item.note}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
