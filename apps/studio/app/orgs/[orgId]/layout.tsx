import Link from "next/link";
import { ApiStatus } from "../../../components/api-status";

const NAV = [
  ["workflows", "Workflows"],
  ["executions", "Executions"],
  ["connectors", "Connectors"],
  ["approvals", "Approvals"],
  ["settings", "Settings"],
] as const;

export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ orgId: string }>;
}) {
  const { orgId } = await params;
  return (
    <div className="shell">
      <aside className="sidebar">
        <h2>{orgId}</h2>
        <nav aria-label="Organization">
          {NAV.map(([path, label]) => (
            <Link key={path} href={`/orgs/${orgId}/${path}`}>
              {label}
            </Link>
          ))}
        </nav>
        <p>
          <ApiStatus />
        </p>
      </aside>
      <main id="main" className="content">
        {children}
      </main>
    </div>
  );
}
