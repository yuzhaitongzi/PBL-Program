import { z } from "zod";

export const LEARNING_PATH = "/api/account/learning";
export const LEARNING_SUMMARY_PATH = "/api/account/learning-summary";
export const LEARNING_STUDENTS_PATH = "/api/account/learning-students";
export const LEARNING_BODY_LIMIT = 256 * 1024;

const id = z.string().min(1).max(200);
const label = z.string().min(1).max(300);
const text = z.string().max(12000);
const count = z.number().int().min(0).max(100);
const timestamp = z.number().int().positive().max(8_640_000_000_000_000);
const points = z.array(label).max(50);
const type = z.enum(["single", "multiple", "judge", "calc"]);
const answers = z.record(id, text);
const question = z.object({
  questionId: id, chapterId: id, sectionId: id, points, type, stem: text,
  options: z.array(text).max(30).optional(), answer: text, explanation: text,
  difficulty: z.enum(["易", "中", "难"]),
});
const diagnostic = z.object({
  id, at: timestamp, majorId: z.string().max(200), majorName: label,
  chapterIds: z.array(id).max(30),
  items: z.array(question.pick({ questionId: true, chapterId: true, sectionId: true, points: true, type: true, stem: true })
    .extend({ userAnswer: text, correctAnswer: text, correct: z.boolean() })).min(1).max(30),
  score: count, total: count,
});
const practice = z.object({
  id, point: label, createdAt: timestamp, questionIds: z.array(id).min(1).max(20),
  items: z.array(question).max(20).optional(),
  answers, completedAt: timestamp.nullable(), score: count.nullable(), total: count,
});
const homework = z.object({
  id, title: label, chapterIds: z.array(id).max(30), items: z.array(question).min(1).max(50),
  dueAt: timestamp.nullable(), createdAt: timestamp, closed: z.boolean(),
});
const submission = z.object({
  id, homeworkId: id, answers, submittedAt: timestamp, score: count, total: count,
  results: z.array(z.object({
    questionId: id, userAnswer: text, correct: z.boolean(),
    errorKind: z.enum(["knowledge", "method", "careless"]).nullable(),
  })).min(1).max(50),
});
export const learningChange = z.discriminatedUnion("action", [
  z.object({ action: z.literal("diagnostic"), record: diagnostic }),
  z.object({ action: z.literal("practice"), record: practice.refine((p) =>
    p.completedAt === null ? p.score === null : p.score !== null && p.score <= p.total) }),
  z.object({ action: z.literal("submission"), record: z.object({ homework, submission })
    .refine((r) => r.homework.id === r.submission.homeworkId) }),
  z.object({ action: z.literal("clear-diagnostics") }),
]);
export type LearningChange = z.infer<typeof learningChange>;
type SavedChange = Exclude<LearningChange, { action: "clear-diagnostics" }>;
export type LearningRecords = {
  [K in SavedChange["action"]]: Extract<SavedChange, { action: K }>["record"][];
};
export type LearningSnapshot = { userId: string; records: LearningRecords };
export type StudentLearningOverview = {
  userId: string;
  email: string;
  completedSections: string[];
  records: LearningRecords;
};

export type LearningSummary = {
  students: number;
  sections: { sectionId: string; students: number }[];
  diagnostics: { attempts: number; correct: number; total: number };
  points: { point: string; correct: number; total: number }[];
  practice: { point: string; assigned: number; completed: number; correct: number; total: number }[];
  homework: { title: string; submissions: number; correct: number; total: number }[];
};
