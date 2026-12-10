"use client";

import { useClassroom } from "@/lib/classroom";
import type { Question, QuestionType } from "@/content/questions";
import { isAutoGradable } from "@/lib/diagnostic";

export const QUIZ_KEY = "et.quiz.session.v1";

export type QuizQuestion = {
  questionId: string;
  chapterId: string;
  sectionId: string;
  points: string[];
  type: QuestionType;
  stem: string;
  options?: string[];
  answer: string;
  explanation: string;
  images?: string[];
};

export type QuizResponse = {
  id: string;
  student: string;
  answers: Record<string, string>;
  submittedAt: number;
  score: number;
  total: number;
};

export type QuizSession = {
  code: string;
  createdAt: number;
  title: string;
  chapterIds: string[];
  questions: QuizQuestion[];
  status: "open" | "closed";
  responses: QuizResponse[];
};

export function generateCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function snapshotQuestion(q: Question): QuizQuestion {
  return {
    questionId: q.id,
    chapterId: q.chapterId,
    sectionId: q.sectionId,
    points: [...q.points],
    type: q.type,
    stem: q.stem,
    options: q.options ? [...q.options] : undefined,
    answer: q.answer,
    explanation: q.explanation,
    images: q.images ? [...q.images] : undefined,
  };
}

export function buildQuizQuestions(
  pool: Question[],
  chapterIds: string[],
  count: number,
): QuizQuestion[] {
  const candidates = pool.filter(
    (q) => isAutoGradable(q) && chapterIds.includes(q.chapterId),
  );
  const shuffled = [...candidates];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length)).map(snapshotQuestion);
}

export function gradeQuestion(q: QuizQuestion, answer: string): boolean {
  if (!answer) return false;
  return answer.trim().toUpperCase() === q.answer.trim().toUpperCase();
}

export function loadQuizSession(): QuizSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(QUIZ_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuizSession;
    if (!parsed || !Array.isArray(parsed.questions)) return null;
    return { ...parsed, responses: parsed.responses ?? [] };
  } catch {
    return null;
  }
}

export function saveQuizSession(session: QuizSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(QUIZ_KEY, JSON.stringify(session));
}

export function clearQuizSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(QUIZ_KEY);
}

/** 统计某题各选项的作答人数 */
export function optionDistribution(
  session: QuizSession,
  question: QuizQuestion,
): { label: string; count: number }[] {
  const labels =
    question.type === "judge"
      ? ["对", "错"]
      : (question.options ?? []).map((_, i) => "ABCDEF"[i] ?? String(i + 1));

  return labels.map((label) => ({
    label,
    count: session.responses.filter(
      (r) => (r.answers[question.questionId] ?? "").toUpperCase() === label,
    ).length,
  }));
}

export function questionAccuracy(
  session: QuizSession,
  question: QuizQuestion,
): { correct: number; total: number; rate: number } {
  const submitted = session.responses.length;
  const correct = session.responses.filter((r) =>
    gradeQuestion(question, r.answers[question.questionId] ?? ""),
  ).length;
  return {
    correct,
    total: submitted,
    rate: submitted === 0 ? 0 : correct / submitted,
  };
}

const SURNAMES = ["王", "李", "张", "刘", "陈", "杨", "赵", "黄", "周", "吴"];
const GIVEN = ["同学", "同学", "同学", "同学"];

export function randomStudentName(): string {
  const s = SURNAMES[Math.floor(Math.random() * SURNAMES.length)];
  const g = GIVEN[Math.floor(Math.random() * GIVEN.length)];
  return `${s}${g}${Math.floor(10 + Math.random() * 90)}`;
}

/** 生成一份随机的模拟作答，用于课堂演示 */
export function randomResponse(session: QuizSession): QuizResponse {
  const answers: Record<string, string> = {};
  session.questions.forEach((q) => {
    const labels =
      q.type === "judge"
        ? ["对", "错"]
        : (q.options ?? []).map((_, i) => "ABCDEF"[i] ?? String(i + 1));
    // 七成概率答对
    const pick = Math.random() < 0.7 ? q.answer : labels[Math.floor(Math.random() * labels.length)];
    answers[q.questionId] = pick;
  });
  const score = session.questions.filter((q) => gradeQuestion(q, answers[q.questionId])).length;
  return {
    id: `r-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
    student: randomStudentName(),
    answers,
    submittedAt: Date.now(),
    score,
    total: session.questions.length,
  };
}

export function useQuizSession() {
  const { snapshot, ready, error, update, user } = useClassroom("quiz");
  const shared = snapshot.shared.data as QuizSession | null;
  const responses = user?.role === "teacher" ? snapshot.students.flatMap((student) => {
    const record = student.document.data as { code?: string; createdAt?: number; response?: QuizResponse } | null;
    return record && record.code === shared?.code && record.createdAt === shared?.createdAt && record.response ? [{ ...record.response, student: student.email }] : [];
  }) : [];
  const personal = snapshot.personal.data as { code?: string; createdAt?: number; response?: QuizResponse } | null;
  const ownResponse = personal?.code === shared?.code && personal?.createdAt === shared?.createdAt ? personal?.response ?? null : null;
  const session = shared ? { ...shared, responses: [...(shared.responses ?? []), ...responses] } : null;
  function mutate(fn: (session: QuizSession) => QuizSession) {
    if (!user || !session) return Promise.resolve(false);
    if (user.role === "teacher") {
      return update("shared", user.id, (data) => data ? fn(data as QuizSession) : data);
    } else {
      const next = fn(session);
      const response = next.responses[next.responses.length - 1];
      return response ? update("personal", user.id, () => ({ code: session.code, createdAt: session.createdAt, response })) : Promise.resolve(false);
    }
  }
  function start(value: QuizSession) { if (user?.role === "teacher") update("shared", user.id, () => value); }
  function stop() { mutate((value) => ({ ...value, status: "closed" })); }
  function reset() { if (user?.role === "teacher") update("shared", user.id, () => null); }
  return { session, ownResponse, ready, error, mutate, start, stop, reset };
}
