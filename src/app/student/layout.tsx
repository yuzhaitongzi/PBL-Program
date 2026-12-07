import { AgentWidget } from "@/components/agent-widget";
import { requirePageAccount } from "@/lib/account-server";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requirePageAccount("student");
  return (
    <>
      {children}
      <AgentWidget />
    </>
  );
}
