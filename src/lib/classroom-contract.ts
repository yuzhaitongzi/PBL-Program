export const CLASSROOM_PATH = "/api/account/classroom";
export const CLASSROOM_BODY_LIMIT = 4 * 1024 * 1024;
export type ClassroomKind = "projects" | "tasks" | "homework" | "quiz";
export type ClassroomDocument = { revision: number; data: unknown };
export type ClassroomSnapshot = {
  shared: ClassroomDocument;
  personal: ClassroomDocument;
  evaluation: ClassroomDocument;
  students: { userId: string; email: string; document: ClassroomDocument; evaluation: ClassroomDocument }[];
};
