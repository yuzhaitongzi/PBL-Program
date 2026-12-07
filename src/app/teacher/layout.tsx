import { TeacherAgentWidget } from "@/components/teacher-agent-widget";
import { requirePageAccount } from "@/lib/account-server";

export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageAccount("teacher");
  return (
    <>
      {children}
      <TeacherAgentWidget />
    </>
  );
}
