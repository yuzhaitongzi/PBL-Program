import { StudentLearning } from "@/components/student-learning";
import { AgentWidget } from "@/components/agent-widget";
import { requirePageAccount } from "@/lib/account-server";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageAccount("student");
  return (
    <>
      <StudentLearning key={user.id} userId={user.id}>{children}</StudentLearning>
      <AgentWidget />
    </>
  );
}
