## What and why

## Milestone and spec references

- Milestone: M?
- Spec sections / feature IDs:

## Checklist

- [ ] Respects the dependency rule (pure packages import no AWS SDK or `node:*`; services import no HTTP/tRPC/AWS)
- [ ] Tenant-owned data is reached through `OrgScope`
- [ ] No secrets, tokens or payloads in logs
- [ ] Tests added: unit / property / contract / integration as appropriate
- [ ] `pnpm lint`, `pnpm check-types`, `pnpm test`, `pnpm check-imports` pass
- [ ] ADR added or updated if a decision changed
- [ ] `cdk diff` reviewed: removal policies, IAM, new resources tagged `platform:stack`
- [ ] Security gate items for this milestone covered (see docs/plan)
