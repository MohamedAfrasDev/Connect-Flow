import type { OrgScope } from "@connectflow/persistence";

/** Answers whether a user belongs to an organization. The DynamoDB-backed lookup arrives in M3. */
export interface MembershipLookup {
  isMember(scope: OrgScope, userId: string): Promise<boolean>;
}

/** M0 stub: nobody is a member, so org-scoped procedures fail closed. */
export const denyAllMemberships: MembershipLookup = {
  isMember: async () => false,
};
