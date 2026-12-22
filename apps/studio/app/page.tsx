import Link from "next/link";
import { ApiStatus } from "../components/api-status";

export default function Home() {
  return (
    <main id="main" className="landing">
      <h1>ConnectFlow Studio</h1>
      <p className="muted">
        Typed visual workflows compiled to AWS Step Functions. Sign-in arrives in milestone M3; until then use the demo
        organization.
      </p>
      <p>
        <ApiStatus />
      </p>
      <p>
        <Link href="/orgs/demo/workflows">Open demo organization →</Link>
      </p>
    </main>
  );
}
