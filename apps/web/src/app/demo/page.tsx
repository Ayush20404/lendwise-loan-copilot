"use client";

import { useEffect, useState } from "react";
import run from "./recording.json";
import styles from "./replay.module.css";

const steps = [
  { label: "Intake", title: "What is missing from the file?", value: "₹48,00,000", unit: "Requested amount",
    text: "Northstar Components Ltd has applied for a business loan. The reviewer runs the sample checks before attaching any evidence.",
    evidence: "Initial result  •  " + run.before.replaceAll("_", " "), tool: "POST  /policy-checks/run" },
  { label: "Evidence", title: "Find the invoice payments", value: run.matchingPages + " matches", unit: "Search term  /  invoice",
    text: "The reviewer attaches the sample bank statement. The API extracts text from " + run.extractedPages + " pages and PostgreSQL finds the pages that mention invoices.",
    evidence: "Page 1 lists payments. Page 2 explains that all transactions are fictional.", tool: "search_case_evidence" },
  { label: "Checks", title: "Run the same rules again", value: run.after === "pass" ? "Pass" : run.after, unit: "Sample policy  /  DEMO-SME-OPS-1.0",
    text: "The requested amount is within the sample band. A document is attached and its text is readable. The earlier result stays on file.",
    evidence: "These checks show that evidence is available. A person must verify its accuracy and decide what to do next.", tool: "get_latest_policy_check" },
  { label: "Assistant", title: "What is the closing balance?", value: "₹16,94,000", unit: "Verified against the statement",
    text: "Two pages mention the closing balance. Only the first gives a figure. The assistant reads both pages before answering.",
    evidence: run.answer, tool: "search_case_evidence  →  get_case_document_page × 2" },
  { label: "Review", title: "Leave a trace for the next reviewer", value: run.events + " events", unit: "Activity log",
    text: "The assistant drafts a memo. A reviewer requests confirmation of the statement period, then closes the task. The log records case creation, the request and completion.",
    evidence: "The reviewer decides whether the evidence is sufficient. The assistant has read-only tools.", tool: "get_case_summary  →  get_latest_policy_check  →  search_case_evidence" }
];

export default function Demo() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const step = steps[index];
  const last = index === steps.length - 1;
  function jump(i: number) { setPlaying(false); setIndex(i); }
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (index === steps.length - 1) setPlaying(false);
      else setIndex(index + 1);
    }, 8000);
    return () => clearTimeout(timer);
  }, [index, playing]);

  return <main className={styles.page}>
    <header><a href="/login"><b>Lendwise</b> / Loan operations</a>
      <a href="https://github.com/Ayush20404/lendwise-loan-copilot">View code ↗</a></header>
    <div className="eyebrow">RECORDED API RUN &nbsp; / &nbsp; SYNTHETIC DATA</div>
    <h1>From loan request to review memo</h1>
    <p>Follow a sample case in five steps. This replay uses saved results and never connects to a live case.</p>
    <nav aria-label="Walkthrough steps">{steps.map((s,i) =>
      <button key={s.label} aria-current={index === i ? "step" : undefined} onClick={() => jump(i)}>0{i+1} &nbsp; {s.label}</button>)}</nav>
    <section aria-live="polite" aria-atomic="true">
      <div><small>STEP 0{index+1} / 05</small><h2>{step.title}</h2><p>{step.text}</p>
      <code>{step.tool}</code></div>
      <article><small>{step.unit}</small><strong>{step.value}</strong><p>{step.evidence}</p>
        {last ? <details onToggle={e=>{if(e.currentTarget.open) setPlaying(false);}}><summary>Read the draft memo</summary>{run.memo}</details> :
          index > 0 && <a href="https://github.com/Ayush20404/lendwise-loan-copilot/blob/main/sample-data/synthetic-business-bank-statement.pdf">Inspect the source PDF ↗</a>}
      </article>
    </section>
    <footer><button disabled={!index} onClick={()=>jump(index-1)}>← Back</button>
      <button onClick={()=>{if(last && !playing) setIndex(0); setPlaying(!playing);}}>{playing ? "Pause" : "▶ Play"}</button>
      <button onClick={()=>jump(last ? 0 : index+1)}>{last ? "Replay ↺" : "Next →"}</button></footer>
  </main>;
}
