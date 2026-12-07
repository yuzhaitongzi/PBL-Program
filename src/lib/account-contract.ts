export type AccountRole = "student" | "teacher";

export type AccountUser = {
  id: string;
  email: string;
  role: AccountRole;
};

export type AccountSnapshot = {
  user: AccountUser | null;
  completedSections: string[];
};

export const PROGRESS_PATH = "/api/account/progress";
export const ACCOUNT_PATH = "/api/account/session";
export const SEND_CODE_PATH = "/api/auth/email-otp/send-verification-otp";
export const SIGN_IN_PATH = "/api/auth/sign-in/email-otp";
export const SIGN_OUT_PATH = "/api/auth/sign-out";
