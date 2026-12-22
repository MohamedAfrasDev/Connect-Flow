import { notFound } from "next/navigation";
import { Gallery } from "./gallery";

/** Development-only gallery of every `@repo/ui` primitive (M0-40). */
export default function ComponentsPage() {
  // Set by Next.js itself, not a task input.
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
