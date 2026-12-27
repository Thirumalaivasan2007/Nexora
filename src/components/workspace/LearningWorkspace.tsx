"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Sparkle, Trash } from "@phosphor-icons/react";
import { Button, Panel, PanelHeader, StatusBadge, TabStrip } from "@/components/ui/Primitives";
import { DivisionGuideBanner } from "./DivisionGuideBanner";

interface LearningItem {
  id: string;
  kind: string;
  title: string;
  credits: number;
  gradePoints: number;
  metaJson?: {
    output?: Record<string, unknown>;
  };
}

interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation?: string;
}

interface Flashcard {
  front: string;
  back: string;
}

export function LearningWorkspace() {
  const [tab, setTab] = useState<"ai" | "courses">("ai");
  const [items, setItems] = useState<LearningItem[]>([]);

  // Course / CGPA state
  const [subName, setSubName] = useState("");
  const [subCredits, setSubCredits] = useState(4);
  const [subPoints, setSubPoints] = useState(9);
  const [courseNotice, setCourseNotice] = useState<string | null>(null);

  // AI Learning mode state
  const [mode, setMode] = useState<"tutor" | "quiz" | "flashcards" | "plan" | "exam">("tutor");
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiOutput, setAiOutput] = useState<Record<string, unknown> | null>(null);
  const [activeMode, setActiveMode] = useState<string>("tutor");
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});

  useEffect(() => {
    fetch("/api/verticals/learning", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: LearningItem[] } | null) => {
        if (data && Array.isArray(data.items)) {
          setItems(data.items);
        }
      })
      .catch(() => {});
  }, []);

  const courses = useMemo(() => items.filter((i) => i.kind === "course"), [items]);

  const cgpa = useMemo(() => {
    const totalCredits = courses.reduce((s, g) => s + g.credits, 0);
    const weighted = courses.reduce((s, g) => s + g.credits * g.gradePoints, 0);
    return totalCredits ? (weighted / totalCredits).toFixed(2) : "0.00";
  }, [courses]);

  const handleAddCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subName.trim()) return;
    setCourseNotice(null);
    const res = await fetch("/api/verticals/learning", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_course",
        subject: subName.trim(),
        credits: subCredits,
        points: subPoints,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; item?: LearningItem; error?: string };
    if (res.ok && data.item) {
      setItems((prev) => [data.item!, ...prev]);
      setSubName("");
    } else {
      setCourseNotice(data.error ?? "Only Admin or Developer roles can save courses.");
    }
  };

  const handleDeleteItem = async (id: string) => {
    setCourseNotice(null);
    const res = await fetch(`/api/verticals/learning?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setItems((prev) => prev.filter((i) => i.id !== id));
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setCourseNotice(data.error ?? "Unable to remove item.");
    }
  };

  const handleRunAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setAiError(null);
    setSelectedAnswers({});
    setFlippedCards({});
    try {
      const res = await fetch("/api/verticals/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ai", mode, topic: topic.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        item?: LearningItem;
        result?: Record<string, unknown>;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setAiError(data.error ?? "Unable to generate learning content.");
      } else {
        setAiOutput(data.result);
        setActiveMode(mode);
        if (data.item) setItems((prev) => [data.item!, ...prev]);
      }
    } catch {
      setAiError("Request failed.");
    } finally {
      setLoading(false);
    }
  };

  const quizQuestions = Array.isArray(aiOutput?.questions)
    ? (aiOutput.questions as QuizQuestion[])
    : [];
  const flashcards = Array.isArray(aiOutput?.cards)
    ? (aiOutput.cards as Flashcard[])
    : [];
  const studyDays = Array.isArray(aiOutput?.days)
    ? (aiOutput.days as Array<{ day: string; focus: string; hours: number; task: string }>)
    : [];

  return (
    <div className="space-y-5">
      <DivisionGuideBanner
        divisionId="learning"
        onSelectExample={(ex) => {
          setTab("ai");
          setMode(ex.label.includes("Quiz") ? "quiz" : "plan");
          setTopic(ex.value);
        }}
        actionHint="Click Generate below"
      />
      <TabStrip
        ariaLabel="Learning tools"
        value={tab}
        onChange={setTab}
        items={[
          { id: "ai", label: "AI Tutor, Quiz, Flashcards & Study Plan" },
          { id: "courses", label: "CGPA & Coursework Tracker", count: courses.length },
        ]}
      />

      {tab === "ai" && (
        <div className="space-y-5">
          <Panel padded>
            <form onSubmit={handleRunAi} className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-12 items-end">
                <div className="sm:col-span-3">
                  <label className="block font-medium text-ink mb-1">Learning Tool</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as typeof mode)}
                    className="h-9 w-full rounded-md border border-line bg-canvas px-2.5 text-ink"
                  >
                    <option value="tutor">AI Tutor</option>
                    <option value="quiz">MCQ Quiz Generator</option>
                    <option value="flashcards">Flashcard Deck</option>
                    <option value="plan">7-Day Study Planner</option>
                    <option value="exam">Exam Answer Prep</option>
                  </select>
                </div>
                <div className="sm:col-span-7">
                  <label className="block font-medium text-ink mb-1">
                    Topic / Syllabus / Concept
                  </label>
                  <input
                    type="text"
                    required
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. ACID transactions & PostgreSQL MVCC, or OSI 7 layers..."
                    className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="primary" size="md" loading={loading} className="w-full">
                    <Sparkle size={14} aria-hidden="true" />
                    <span>Generate</span>
                  </Button>
                </div>
              </div>
              {aiError && <p className="text-[var(--status-danger)]">{aiError}</p>}
            </form>
          </Panel>

          {aiOutput && (
            <Panel>
              <PanelHeader
                title={String(aiOutput.title ?? "Learning Output")}
                actions={<StatusBadge tone="verified" label={activeMode.toUpperCase()} />}
              />
              <div className="p-5 space-y-4 text-xs">
                {activeMode === "quiz" && quizQuestions.length > 0 && (
                  <div className="space-y-4">
                    {quizQuestions.map((q, qi) => {
                      const chosen = selectedAnswers[qi];
                      return (
                        <div key={qi} className="rounded-md border border-line bg-canvas p-4 space-y-2">
                          <div className="font-semibold text-sm text-ink">
                            {qi + 1}. {q.question}
                          </div>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {q.options.map((opt, oi) => {
                              const isPicked = chosen === oi;
                              const isRight = chosen !== undefined && oi === q.answerIndex;
                              const isWrong = isPicked && oi !== q.answerIndex;
                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() => setSelectedAnswers((p) => ({ ...p, [qi]: oi }))}
                                  className={`rounded border px-3 py-2 text-left transition-colors cursor-pointer ${
                                    isRight
                                      ? "border-[var(--status-verified)] bg-[var(--status-verified-soft)] text-ink"
                                      : isWrong
                                      ? "border-[var(--status-danger)] bg-[var(--status-danger-soft)] text-ink"
                                      : isPicked
                                      ? "border-[var(--accent-primary)] bg-brand-soft"
                                      : "border-line bg-subtle hover:bg-hover"
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {chosen !== undefined && q.explanation && (
                            <p className="text-ink-secondary pt-1">{q.explanation}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {activeMode === "flashcards" && flashcards.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {flashcards.map((card, idx) => {
                      const flipped = Boolean(flippedCards[idx]);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFlippedCards((p) => ({ ...p, [idx]: !p[idx] }))}
                          className="min-h-[120px] rounded-md border border-line bg-canvas p-4 text-left hover:bg-hover transition-colors cursor-pointer flex flex-col justify-between"
                        >
                          <div className="text-[10px] font-mono uppercase text-ink-muted">
                            {flipped ? "Answer" : "Concept (Click to flip)"}
                          </div>
                          <div className="text-sm font-medium text-ink py-2">
                            {flipped ? card.back : card.front}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeMode === "plan" && studyDays.length > 0 && (
                  <div className="divide-y divide-line-subtle rounded-md border border-line">
                    {studyDays.map((d, i) => (
                      <div key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <div>
                          <span className="font-semibold text-ink">{d.day}: {d.focus}</span>
                          <div className="text-ink-secondary mt-0.5">{d.task}</div>
                        </div>
                        <StatusBadge tone="info" label={`${d.hours}h`} />
                      </div>
                    ))}
                  </div>
                )}

                {(activeMode === "tutor" || activeMode === "exam") && (
                  <div className="space-y-3 text-sm text-ink">
                    {typeof aiOutput.explanation === "string" && (
                      <p className="leading-relaxed whitespace-pre-line">{aiOutput.explanation}</p>
                    )}
                    {typeof aiOutput.definition === "string" && (
                      <p className="rounded border border-line bg-subtle p-3">
                        <strong>Definition: </strong>{aiOutput.definition}
                      </p>
                    )}
                    {Array.isArray(aiOutput.keySteps ?? aiOutput.keyPoints) && (
                      <ul className="list-disc pl-5 space-y-1 text-xs text-ink-secondary">
                        {((aiOutput.keySteps ?? aiOutput.keyPoints) as string[]).map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    )}
                    {typeof aiOutput.example === "string" && aiOutput.example && (
                      <div className="rounded border border-line bg-canvas p-3 text-xs">
                        <strong>Example: </strong>{aiOutput.example}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Panel>
          )}
        </div>
      )}

      {tab === "courses" && (
        <Panel>
          <PanelHeader
            title="CGPA Calculator &amp; Persisted Coursework"
            description="Saved per workspace & user account."
            actions={<StatusBadge tone="verified" label={`Computed CGPA: ${cgpa}`} />}
          />
          <div className="p-5 space-y-4 text-xs">
            <form onSubmit={handleAddCourse} className="grid gap-2.5 sm:grid-cols-12 items-end">
              <div className="sm:col-span-5">
                <label className="block font-medium text-ink mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Enter course name..."
                  className="h-9 w-full rounded-md border border-line bg-canvas px-3 text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-ink mb-1">Credits</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={subCredits}
                  onChange={(e) => setSubCredits(Number(e.target.value) || 1)}
                  className="h-9 w-full rounded-md border border-line bg-canvas px-2.5 font-mono text-ink"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-ink mb-1">Grade Pts</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={subPoints}
                  onChange={(e) => setSubPoints(Number(e.target.value) || 0)}
                  className="h-9 w-full rounded-md border border-line bg-canvas px-2.5 font-mono text-ink"
                />
              </div>
              <div className="sm:col-span-3">
                <Button type="submit" variant="primary" size="md" className="w-full">
                  <Plus size={14} aria-hidden="true" />
                  <span>Save Course</span>
                </Button>
              </div>
            </form>

            {courseNotice && (
              <div role="alert" className="rounded border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-[var(--status-danger)]">
                {courseNotice}
              </div>
            )}

            {courses.length === 0 ? (
              <div className="rounded border border-dashed border-line p-6 text-center text-ink-muted">
                No courses logged yet.
              </div>
            ) : (
              <div className="space-y-2">
                {courses.map((g) => (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-canvas px-4 py-2.5"
                  >
                    <span className="font-medium text-ink">{g.title}</span>
                    <div className="flex items-center gap-4 font-mono">
                      <span className="text-ink-muted">{g.credits} credits</span>
                      <span className="text-ink">{g.gradePoints} pts</span>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleDeleteItem(g.id)}
                        aria-label={`Remove ${g.title}`}
                      >
                        <Trash size={13} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
