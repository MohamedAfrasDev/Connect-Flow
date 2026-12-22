/**
 * Tenant scope. Every repository call takes an `OrgScope`; there is no way to
 * read or write a tenant-owned item without one (architectural invariant 7).
 */
export interface OrgScope {
  readonly organizationId: string;
}

const SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;

/**
 * Key segments must not contain the `#` delimiter, otherwise a crafted ID such
 * as `a#WF#b` could address another tenant's partition.
 */
export function assertKeySegment(value: string, label: string): string {
  if (!SEGMENT.test(value)) {
    throw new InvalidKeySegmentError(label);
  }
  return value;
}

export function orgScope(organizationId: string): OrgScope {
  assertKeySegment(organizationId, "organizationId");
  return Object.freeze({ organizationId });
}

export class InvalidKeySegmentError extends Error {
  constructor(label: string) {
    super(`Invalid key segment for ${label}: only [A-Za-z0-9_-], 1-128 chars`);
    this.name = "InvalidKeySegmentError";
  }
}

export class ScopeViolationError extends Error {
  constructor() {
    super("Key does not belong to the supplied organization scope");
    this.name = "ScopeViolationError";
  }
}
