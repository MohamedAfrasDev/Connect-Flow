"use client";

import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "../lib/trpc";

export function ApiStatus() {
  const trpc = useTRPC();
  const ping = useQuery(trpc.health.ping.queryOptions());
  if (ping.isPending) return <span className="badge">checking API…</span>;
  if (ping.isError)
    return (
      <span className="badge bad" role="status">
        API unreachable
      </span>
    );
  return (
    <span className="badge ok" role="status">
      API ok · v{ping.data.version}
    </span>
  );
}
