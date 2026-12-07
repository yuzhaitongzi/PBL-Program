import type { D1Database } from "@cloudflare/workers-types";
import { learningChange, type LearningRecords, type LearningSnapshot, type LearningSummary } from "../src/lib/learning-contract";

export async function readLearning(db: D1Database, userId: string): Promise<LearningSnapshot> {
  const rows = await db.prepare(
    "SELECT kind, payload FROM learning_record WHERE user_id = ?",
  ).bind(userId).all<{ kind: keyof LearningRecords; payload: string }>();
  const records: LearningRecords = { diagnostic: [], practice: [], submission: [] };
  for (const { kind, payload } of rows.results) records[kind].push(JSON.parse(payload));
  records.diagnostic.sort((a, b) => b.at - a.at);
  records.practice.sort((a, b) => b.createdAt - a.createdAt);
  records.submission.sort((a, b) => b.submission.submittedAt - a.submission.submittedAt);
  return { userId, records };
}

export async function saveLearning(db: D1Database, userId: string, input: unknown) {
  const change = learningChange.safeParse(input);
  if (!change.success) return false;
  const { action } = change.data;
  if (action === "clear-diagnostics") {
    await db.prepare("DELETE FROM learning_record WHERE user_id = ? AND kind = 'diagnostic'").bind(userId).run();
    return true;
  }

  const key = change.data.action === "practice" ? change.data.record.point
    : change.data.action === "submission" ? change.data.record.homework.id
    : change.data.record.id;
  // Completed practice and submitted attempts are immutable. Retried requests and stale
  // tabs must not overwrite them. Only the saved practice question set can be completed.
  await db.prepare(`
    INSERT INTO learning_record (user_id, kind, record_key, payload) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, kind, record_key) DO UPDATE SET payload = excluded.payload
    WHERE excluded.kind = 'practice'
      AND json_extract(learning_record.payload, '$.completedAt') IS NULL
      AND json_extract(excluded.payload, '$.completedAt') IS NOT NULL
      AND json_extract(learning_record.payload, '$.id') = json_extract(excluded.payload, '$.id')
  `).bind(userId, action, key, JSON.stringify(change.data.record)).run();
  return true;
}

export async function summarizeLearning(db: D1Database): Promise<LearningSummary> {
  const [students, sections, diagnostics, points, practice, homework] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS count FROM (
      SELECT user_id FROM section_progress UNION SELECT user_id FROM learning_record
    )`),
    db.prepare(`SELECT section_id AS sectionId, COUNT(*) AS students
      FROM section_progress GROUP BY section_id ORDER BY students DESC, section_id LIMIT 15`),
    db.prepare(`SELECT COUNT(*) AS attempts,
      COALESCE(SUM(json_extract(payload, '$.score')), 0) AS correct,
      COALESCE(SUM(json_extract(payload, '$.total')), 0) AS total
      FROM learning_record WHERE kind = 'diagnostic'`),
    db.prepare(`SELECT point.value AS point, SUM(json_extract(item.value, '$.correct')) AS correct, COUNT(*) AS total
      FROM learning_record, json_each(learning_record.payload, '$.items') AS item, json_each(item.value, '$.points') AS point
      WHERE kind = 'diagnostic' GROUP BY point.value ORDER BY 1.0 * correct / total, total DESC, point.value LIMIT 12`),
    db.prepare(`SELECT json_extract(payload, '$.point') AS point, COUNT(*) AS assigned,
      COUNT(json_extract(payload, '$.completedAt')) AS completed,
      COALESCE(SUM(json_extract(payload, '$.score')), 0) AS correct,
      SUM(CASE WHEN json_extract(payload, '$.completedAt') IS NOT NULL THEN json_extract(payload, '$.total') ELSE 0 END) AS total
      FROM learning_record WHERE kind = 'practice' GROUP BY point ORDER BY assigned DESC, point LIMIT 12`),
    db.prepare(`SELECT MIN(json_extract(payload, '$.homework.title')) AS title, COUNT(*) AS submissions,
      SUM(json_extract(payload, '$.submission.score')) AS correct,
      SUM(json_extract(payload, '$.submission.total')) AS total
      FROM learning_record WHERE kind = 'submission'
      GROUP BY json_extract(payload, '$.homework.id') ORDER BY submissions DESC, title LIMIT 12`),
  ]);
  return {
    students: (students.results[0] as { count: number }).count,
    sections: sections.results as LearningSummary["sections"],
    diagnostics: diagnostics.results[0] as LearningSummary["diagnostics"],
    points: points.results as LearningSummary["points"],
    practice: practice.results as LearningSummary["practice"],
    homework: homework.results as LearningSummary["homework"],
  };
}
