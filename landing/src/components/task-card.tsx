"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import styles from "./task-card.module.css";

type Status = "done" | "running" | "pending";

type Step = {
  id: string;
  verb: string;
  target: string;
  result?: string;
  status: Status;
  progress?: number;
};

const initialPrompt = "The app crashes after login on Android. Find it, fix it and build a release APK.";

const initialSteps: Step[] = [
  { id: "read", verb: "Read", target: "src/auth/session.ts", status: "done" },
  { id: "edit", verb: "Edit", target: "session.ts +12 −4", status: "done" },
  { id: "bash", verb: "Bash", target: "bun run test", result: "84 passed", status: "done" },
  { id: "build", verb: "Build", target: "android-apk · release", status: "running", progress: 64 },
];

const idleSteps: Step[] = initialSteps.map((s) => ({ ...s, status: "pending", progress: s.id === "build" ? 0 : undefined }));

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export default function TaskCard() {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [steps, setSteps] = useState<Step[]>(initialSteps);
  const [running, setRunning] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function update(id: string, patch: Partial<Step>) {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  async function run() {
    if (running || !prompt.trim()) return;
    setRunning(true);
    setSteps(idleSteps);

    for (const step of idleSteps) {
      if (!alive.current) return;
      if (step.id === "build") {
        update("build", { status: "running", progress: 0 });
        for (let p = 4; p <= 100; p += 4) {
          await wait(60);
          if (!alive.current) return;
          update("build", { progress: Math.min(p, 100) });
        }
        update("build", { status: "done", progress: undefined, target: "android-apk · release · ready" });
      } else {
        update(step.id, { status: "running" });
        await wait(600);
        if (!alive.current) return;
        update(step.id, { status: "done" });
      }
    }

    setRunning(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      run();
    }
  }

  return (
    <section className={styles.root} aria-label="Agent task">
      <div className={`container ${styles.wrap}`}>
        <div className={styles.card}>
          <header className={styles.head}>
            <span className={styles.dots} aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <span className={styles.title}>Fix login crash</span>
            <span className={styles.meta}>Opus · expensifo</span>
          </header>

          <div className={styles.body}>
            <div className={styles.prompt}>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={onKeyDown}
                rows={2}
                aria-label="Task prompt"
              />
              <button type="button" className={styles.run} onClick={run} disabled={running || !prompt.trim()}>
                {running ? "Running…" : "Run"}
              </button>
            </div>

            <ol className={styles.steps}>
              {steps.map((step) => (
                <li key={step.id} className={styles.step} data-status={step.status}>
                  <StatusIcon status={step.status} progress={step.progress} />
                  <span className={styles.verb}>{step.verb}</span>
                  <code className={styles.target}>{step.target}</code>
                  {step.status === "done" && step.result ? <span className={styles.ok}>{step.result}</span> : null}
                  {step.status === "running" && step.progress !== undefined ? (
                    <span className={styles.pct}>{step.progress}%</span>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

function StatusIcon({ status, progress }: { status: Status; progress?: number }) {
  if (status === "done") {
    return (
      <span className={styles.done} aria-label="done">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
          <path d="M4.5 8.2l2.3 2.3 4.7-4.9" />
        </svg>
      </span>
    );
  }

  if (status === "running" && progress !== undefined) {
    const r = 6;
    const c = 2 * Math.PI * r;
    return (
      <svg className={styles.ring} viewBox="0 0 16 16" width="16" height="16" aria-hidden>
        <circle cx="8" cy="8" r={r} className={styles.ringTrack} />
        <circle
          cx="8"
          cy="8"
          r={r}
          className={styles.ringFill}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - progress / 100)}
          transform="rotate(-90 8 8)"
        />
      </svg>
    );
  }

  return <span className={status === "running" ? styles.spinner : styles.pending} aria-hidden />;
}
