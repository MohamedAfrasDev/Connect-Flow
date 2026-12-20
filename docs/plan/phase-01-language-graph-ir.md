# Phase M1: Language, Graph Model and IR

**Weeks:** 4 to 5 (cumulative 6 to 8) · **Spec:** §09, §10, §11 (expression language), §13 (reducer contract), §14 (tables), §21 (compiler and expression criteria), §25 (M1 row and gates), §26 (open decision on expression surface) · **Back to:** [master plan](README.md)

## 1. Goal and exit criteria

Build the heart of the product with no cloud involved: the typed workflow graph model, the expression language, the compiler front end and the block-structured IR. Prove the IR is runtime-independent with a short in-memory reducer spike, then **freeze IR v1**.

**Exit (spec):** valid and invalid corpora pass; `E-STRUCT-001` and `W-TYPE-UNKNOWN` are covered; the spike runs a sequence, a choice and a parallel block.

Additional exit conditions from this plan:

- IR v1 and expression semantics are frozen and documented (spec: semantics frozen before M2 ends; this plan freezes at M1 exit so M2 does not build on moving ground).
- Same input always yields the same artifact hash (property test).
- Every generated expression terminates within the operation limit (fuzzer).

## 2. Scope in

`graph-model`, `ir`, `expressions`, `compiler` stages 1 to 7 (parse through IR generation) and the capability-stage skeleton, `BackendCompiler` interface, semantic diff, `testkit` generators and corpora, and the time-boxed reducer spike in `reducer`.

## 3. Scope out

ASL generation (M2), native plan generation (M6), any UI (M3), connector execution (M2 and M4), AWS access. The spike is **not** the production reducer; it may be thrown away, kept as the seed of M6, or both, per its findings.

## 4. Entry criteria

M0 exit. Packages are scaffolded and the purity lint rules are active, so everything here is verified to import no AWS or Node-only APIs. The compiler and expressions packages must also run in a browser Web Worker (M3 needs them there), so avoid `node:` imports and `Buffer`; use Web Crypto-compatible hashing (SHA-256 via a small pure implementation or `crypto.subtle` behind an interface).

## 5. Work packages

### WP1.1 Language design decisions (first 3 days)

| Task | Output |
| --- | --- |
| M1-01 Decide the expression language surface (JSONata-like vs custom grammar). Plan default: custom Pratt grammar | ADR-022 final |
| M1-02 Write the **language reference**: node kinds, ports, regions, scoping, variables, errors, limits (from §09 normative rules) | `docs/language/reference.md` |
| M1-03 Write the **expression language reference**: grammar (EBNF), operator precedence table, types, coercion rules, function catalogue, error codes | `docs/language/expressions.md` |
| M1-04 Define diagnostic format: `{ code, severity, message, nodeId?, port?, edgeId?, span?, pathId?, hint? }`; code registry with stable IDs (`E-SCHEMA-*`, `E-GRAPH-*`, `E-STRUCT-001`, `E-STRUCT-002`, `E-SCOPE-001`, `E-SCOPE-002`, `E-DEP-001`, `E-BIND-*`, `E-TYPE-*`, `W-TYPE-UNKNOWN`, `E-CAP-*`, `W-LIMIT-*`, `E-GEN-*`, `E-SCHEMA-UNSUPPORTED`) | `packages/compiler/src/diagnostics/codes.ts` and docs table |

### WP1.2 `graph-model`

| Task | Detail | Acceptance |
| --- | --- | --- |
| M1-10 Types | `WorkflowDefinition { id, organizationId, schemaVersion, revision, nodes[], edges[] }`, `Node { id, kind, parentId?, region?, connectorVersion?, config, position, retryPolicy?, timeoutMs?, declaredOutputSchema? }`, `Edge { id, sourceNodeId, sourcePort, targetNodeId, targetPort }`, `WorkflowVersion` | Type tests |
| M1-11 Node kind registry | Triggers (webhook, manual, schedule), actions (HTTP, mock order API; GitHub/Slack/S3 stubs), data (transform, filter, merge, JSON parse), logic (condition, switch), control (parallel, bounded for-each), timing (wait, delay), approval, code (restricted expression only). Each kind declares ports (typed), config schema, effect type, container/region definitions | Registry unit tests; port definitions are data, not code |
| M1-12 Zod schemas + JSON Schema export | Document-level schema; `schemaVersion` with an upcaster hook for later changes | Malformed corpus fixtures rejected with `E-SCHEMA-*` |
| M1-13 JSON Schema **supported subset** (§10): string, number, integer, boolean, null; arrays with items; objects with properties, required, boolean `additionalProperties`; nullable unions; optional properties; primitive enums; `unknown`. Reject recursive `$ref`, `allOf`, `anyOf`/`oneOf` beyond nullable, `patternProperties`, conditionals with `E-SCHEMA-UNSUPPORTED` | Subset validator + tests |
| M1-14 Assignability function `isAssignable(a, b)` per §10: required properties, extra props allowed unless `additionalProperties:false`, integer to number, null only to nullable, `unknown` flows both ways with warning | Type matrix tests (table-driven, every pair) |
| M1-15 Canonical serialization + hash: stable key ordering, **exclude layout (`position`) and UI-only fields** from the semantic hash, keep full graph separately | Test: moving nodes does not change hash; renaming a config value does |
| M1-16 **Semantic graph diff** (ST-11): added, removed, modified nodes/edges/config with layout changes reported separately | Golden diffs |
| M1-17 Stable ID helpers (nodes, edges), ID collision detection | Property tests |

### WP1.3 `expressions`

Pipeline (§11): source, tokenizer, parser (Pratt), AST, semantic validator, bounded evaluator.

| Task | Detail | Acceptance |
| --- | --- | --- |
| M1-20 Tokenizer with spans (offset, line, column); template delimiters `{{ ... }}` handling for mixed string templates | Token fuzz: never throws on arbitrary input; returns diagnostics |
| M1-21 Pratt parser: literals, arrays, objects, unary and binary operators, ternary, member access, index access, optional access, function calls (allowlisted names only), pipe if chosen | AST snapshot tests; **parse then print returns the same AST** (round-trip property test) |
| M1-22 Parse-time rejection list: prototype traversal, process globals, arbitrary calls, dynamic code, filesystem and network access (§11) | Rejection corpus |
| M1-23 Frozen semantics (§11): numbers are IEEE doubles with integer-safe range checks; money values are strings handled by decimal functions; **no implicit coercion** except number to string in `concat`; cross-type comparison is an error, not false; missing property path returns `null`; `required()` turns null into error; errors carry span, code, node ID; failure class `EXPRESSION_ERROR`, no retry | Semantics spec tests, one test per rule |
| M1-24 Function library (allowlist): string (`upper`, `lower`, `trim`, `concat`, `contains`, `startsWith`, `split`, `join`, `length`, `substring`), numeric (`abs`, `round`, `min`, `max`, `floor`, `ceil`), decimal (`decimalAdd`, `decimalSub`, `decimalMul`, `decimalCompare`), array (`map`/`filter` with restricted lambdas only if the grammar needs them, `first`, `last`, `sum`, `count`, `includes`), object (`keys`, `has`, `get`), null (`coalesce`, `isNull`, `required`), type (`toString`, `toNumber` explicit), time (`now` is **not** allowed in the evaluator; use `execution.startedAt`), JSON (`parseJson`, `toJson`) | Each function has docs, schema and tests; non-deterministic functions excluded |
| M1-25 Context model: `nodes.<id>.output...`, `execution.*` variables, map `item` and `index`, `trigger.*` input | Context typing derived from the typed graph |
| M1-26 Semantic validator against a workflow context: unknown references, unreachable outputs, type inference producing a result type (used by ST-07 typed preview and by the compiler type check) | Tests with declared output schemas |
| M1-27 Bounded evaluator: AST depth 32, 10,000 operations, 256 KiB input, 64 KiB output (configurable via policy); own-property access only; rejects `__proto__`, `constructor`, `prototype` | Limit tests, prototype pollution tests |
| M1-28 **Fuzzer**: generate random expressions (fast-check), assert termination within the operation limit and determinism | Property test runs 10k cases in CI |
| M1-29 **Differential corpus format**: JSON test vectors `{ expression, context, expected | expectedError }` consumed by a runner function, reused in M2 (evaluator Lambda), M3 (Studio worker) and M6 (native worker) | Corpus of at least 300 vectors committed; runner in the package |
| M1-30 Autocomplete data API (for Monaco in M3): given a cursor position and a context, return completions with types | Unit tests on completion sets |

Security gate (§25 M1): input size and depth limits in the parser; bounded evaluation. Covered by M1-27 and the fuzzer.

### WP1.4 `ir`

| Task | Detail | Acceptance |
| --- | --- | --- |
| M1-40 IR types: `Plan { irVersion, compilerVersion, workflowId, version, root: Block, requiredConnectors[], artifactHash }`, `Block = Step[]`, `Step = Task | Choice | Parallel | Map | Wait | Approval | End`, plus the §10 additions: catch blocks keyed by error class, retry policy, timeout policy, cancellation behaviour (cooperative or not), input/output bindings, max iterations and fan-out, effect type | Types + runtime Zod schema |
| M1-41 Stable path IDs (`root/2/branch1/0`) and **task instance IDs** (block path + iteration index), each step carries `sourceNodeId` | Property test: IDs unique and deterministic |
| M1-42 Canonical IR serializer and artifact hash | Same input gives same hash across runs and platforms |
| M1-43 Diagnostic map type: path ID to node ID, for ASL state names and execution history in M2 and M5 | Round-trip tests |
| M1-44 IR validator (invariants: well-formed blocks, unique IDs, bounded counts) | Used as the "internal error only if an invariant breaks" check |

### WP1.5 `compiler`

Each stage is a pure function; analysis stages accumulate diagnostics; later stages do not run after an error (§10 stage contracts).

| Task | Stage | Detail | Acceptance |
| --- | --- | --- | --- |
| M1-50 | Parse and schema validation | Zod + JSON Schema checks; unique IDs, valid handles, node config validated against kind schemas, schema version | Malformed corpus, one fixture per `E-SCHEMA-*` |
| M1-51 | Graph construction | Adjacency index, dangling edges `E-GRAPH-*` | Golden graphs |
| M1-52 | Structural analysis | Region tree; one entry and exit per region; **cross-region edge `E-STRUCT-001`**; cycle detection by DFS `E-STRUCT-002`; unreachable-node warning (BFS/DFS reachability); well-formed containers; Kahn topological order inside regions | Property tests (fast-check graph generator in `testkit`) |
| M1-53 | Semantic analysis | Binding references; dominance on the block tree: reads only from dominating nodes in same or enclosing region; `E-SCOPE-001` (read from branch that may not run, unless explicitly optional), `E-SCOPE-002` (other iterations' outputs), `E-DEP-001` (data reference without control path), `E-BIND-*`; immutable variable bindings; shadowing rejected; required inputs present | Scope corpus covering each rule and each exception |
| M1-54 | Type checking | Gradual typing: known-to-known mismatch error `E-TYPE-*`; unknown into typed input `W-TYPE-UNKNOWN`; possibly-null read warnings; declared output schemas make outputs known; input mapping validated against `inputSchema`; expression result types from M1-26 | Type matrix tests; HTTP bodies and parsed JSON default to unknown |
| M1-55 | IR generation | Typed graph to block tree; choice, parallel, map, wait, approval lowering; retry/timeout/catch/cancellation metadata; effect types from connector manifests; bounds estimation (max iterations, fan-out) | Same input, same hash |
| M1-56 | Capability and resource analysis (skeleton) | `BackendCompiler<TArtifact>` interface (`validateCapabilities`, `generate`); capability table loader; static limit warnings `W-LIMIT-*`; implemented fully in M2 and M6 | Interface + fake backend test |
| M1-57 | Compiler orchestrator `compile(doc, options) -> { diagnostics, plan?, artifacts? }` and `validate(doc)` (stages 1 to 5 only, for the browser) | Never emits a partial plan when diagnostics contain errors |
| M1-58 | Algorithms in a documented module: critical path estimate (weighted DAG), dependency counters (for the native plan, built now so M6 reuses it), version comparison (uses graph-model diff) | Unit tests |
| M1-59 | Worked example from §10 (fetch, paid choice, notify) compiled end to end and committed as a golden IR | Matches the spec example structurally |

### WP1.6 `testkit` and corpora

| Task | Acceptance |
| --- | --- |
| M1-60 Graph generators (fast-check): valid structured graphs (random nested sequence/choice/parallel/map within bounds) and mutators that inject one defect each (cross-region edge, cycle, dangling edge, duplicate ID, dangling handle) | Generators produce graphs the compiler accepts, mutators produce the expected code |
| M1-61 Valid corpus (at least 40 graphs) and invalid corpus (at least 60 graphs, at least one per diagnostic code) stored as JSON with expected diagnostics | Golden-file runner |
| M1-62 Cases required by §10 verification: valid and invalid graphs, branch dominance, unreachable nodes, duplicate IDs, nested maps, unbound inputs, structure violations, deterministic hashes | Listed in a coverage checklist file |
| M1-63 Fixture workflows shared with M2 to M7: `linear-3`, `choice-nested`, `parallel-wide`, `map-bounded`, `wait-long`, `retry-heavy`, `failing-connector` (names match the eight benchmark workloads in §21) | Fixtures committed; compile cleanly |

### WP1.7 Reducer spike (time-boxed: 3 to 4 working days, ADR-004)

Purpose: confirm the IR can be executed by a pure reducer **before the IR is frozen**.

| Task | Detail | Acceptance |
| --- | --- | --- |
| M1-70 Define the typed transition tables as constants `(from, event, to, guard)` for execution, task instance and attempt from §14 and A1 #2 (single execution machine) | `packages/reducer/src/tables.ts` plus a generated markdown rendering script |
| M1-71 Minimal `reduce(state, command) -> { nextState, events, outbox, updates }` over an in-memory state: tasks, dependency counters, skip propagation for unselected choice branches, parallel join counting, no clock/random/IO (time, IDs injected via the command) | Pure by lint rule |
| M1-72 In-memory driver that loops: start, dispatch ready tasks to a fake connector, feed results back as commands | The spike runs: a sequence, a choice, a parallel block (spec exit), and also a map and a wait if time allows |
| M1-73 Findings note: anything in the IR that blocked or complicated execution, with proposed IR changes | `docs/evidence/m1-reducer-spike.md`; IR adjusted **before** the freeze |
| M1-74 Go or no-go on keeping the spike code as the M6 seed | Recorded in ADR-004 follow-up |

### WP1.8 Freeze and documentation

| Task | Acceptance |
| --- | --- |
| M1-80 Freeze IR v1 (`irVersion: 1`), expression semantics v1, diagnostic code registry v1. Future changes must be additive or bump versions with upcasters | `docs/language/frozen-v1.md` lists what is frozen |
| M1-81 Public API docs for each package (README with usage) | READMEs present |
| M1-82 Update the verification measurements: validation timing baseline on a 100-node graph in Node (the browser measure comes in M3) | Recorded in milestone note |

## 6. Interfaces and contracts frozen

`WorkflowDefinition` v1 schema, the diagnostic format and codes, IR v1, `BackendCompiler`, the expression language semantics and limits, the differential corpus format, the supported JSON Schema subset, the canonical hash rules.

## 7. Security gates

Parser size and depth limits; bounded evaluator; own-property-only access; prototype key rejection (M1-22, M1-27, M1-28).

## 8. Tests and evidence

| Evidence | Where |
| --- | --- |
| Valid and invalid corpora, golden diagnostics | `packages/testkit/corpora`, runner in `packages/compiler` |
| `E-STRUCT-001` and `W-TYPE-UNKNOWN` fixtures | Named tests, listed in milestone note |
| Property tests: hash determinism, parse/print round trip, expression termination, graph generators vs mutators | CI |
| Coverage for pure packages | Report in CI |
| Reducer spike findings | `docs/evidence/m1-reducer-spike.md` |
| Milestone note + effort log row | `docs/evidence/m1.md` |

## 9. ADRs

ADR-022 (expression grammar, final), ADR-005 (block-structured IR, confirmed), ADR-006 (gradual typing), ADR-007 (no ASL lowering of expressions), ADR-004 follow-up (spike result).

## 10. Risks and cut options

| Risk | Mitigation |
| --- | --- |
| Language design drift | Freeze at exit; write the reference docs first (WP1.1) |
| Spike expands into the full reducer | Hard time-box; M6 is where the real reducer is built |
| Scope rules (dominance, optional reads) tricky | Dominance on the block tree is simple; build the corpus first |
| Browser compatibility of the packages discovered late | Lint rule bans Node-only imports in pure packages; add a browser smoke test now (Vitest browser mode or a Playwright page loading the built bundle) |

Cut options: reduce the function library to the minimum the starter workflows need (the docs list the rest as additive); skip the map and wait in the spike.

## 11. Deliverables checklist

- [ ] `graph-model`, `ir`, `expressions`, `compiler` implemented with tests
- [ ] Semantic diff and canonical hash
- [ ] Expression language reference + fuzzer + 300-vector differential corpus
- [ ] Valid and invalid corpora with every diagnostic code covered
- [ ] Transition tables as typed constants and the reducer spike with findings
- [ ] IR v1 frozen, language docs, READMEs
- [ ] Tag `m1`
