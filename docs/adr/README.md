# Architecture decision records

Every ADR states the context, the alternatives considered, the decision, the rationale and the consequences (specification section 26). Use [the template](0000-template.md).

ADR-001 to ADR-021 transcribe the specification's decision register. ADR-022 to ADR-025 were added during planning and M0.

| ADR                                                                     | Decision                                                  | Status                                          |
| ----------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------- |
| [001](0001-serverless-aws-native-stack.md)                              | Serverless, AWS-native stack                              | Accepted                                        |
| [002](0002-dual-runtime-behind-one-ir.md)                               | Dual runtime behind one IR                                | Accepted                                        |
| [003](0003-single-owner-per-execution.md)                               | Single owner per execution                                | Accepted                                        |
| [004](0004-managed-runtime-first-experimental-native-runtime-second.md) | Managed runtime first, experimental native runtime second | Accepted (supersedes the native-first revision) |
| [005](0005-block-structured-ir-with-containers-and-regions.md)          | Block-structured IR with containers and regions           | Accepted                                        |
| [006](0006-gradual-typing-with-runtime-schema-enforcement.md)           | Gradual typing with runtime schema enforcement            | Accepted                                        |
| [007](0007-no-expression-lowering-to-asl-in-v1.md)                      | No expression lowering to ASL in v1                       | Accepted                                        |
| [008](0008-dynamodb-on-demand-with-a-transactional-outbox.md)           | DynamoDB on-demand with a transactional outbox            | Accepted                                        |
| [009](0009-fifo-command-queue-with-messagegroupid-per-execution.md)     | FIFO command queue with MessageGroupId per execution      | Accepted                                        |
| [010](0010-event-source-maximumconcurrency-and-a-per-tenant-counter.md) | Event-source maximumConcurrency and a per-tenant counter  | Accepted                                        |
| [011](0011-reduced-byoc-deploy-destroy-cleanup-recorded-demo.md)        | Reduced BYOC (deploy, destroy, cleanup, recorded demo)    | Accepted                                        |
| [012](0012-immutable-runtime-deployment-bindings.md)                    | Immutable runtime deployment bindings                     | Accepted                                        |
| [013](0013-external-side-effect-reconciliation.md)                      | External side-effect reconciliation                       | Accepted                                        |
| [014](0014-durable-timers-through-eventbridge-scheduler.md)             | Durable timers through EventBridge Scheduler              | Accepted                                        |
| [015](0015-tenant-isolation-strategy.md)                                | Tenant isolation strategy                                 | Accepted                                        |
| [016](0016-runtime-parity-semantics.md)                                 | Runtime parity semantics                                  | Accepted                                        |
| [017](0017-build-versus-buy-strategy.md)                                | Build versus buy strategy                                 | Accepted                                        |
| [018](0018-step-functions-as-the-default-managed-backend.md)            | Step Functions as the default managed backend             | Accepted                                        |
| [019](0019-native-runtime-as-a-bounded-engineering-experiment.md)       | Native runtime as a bounded engineering experiment        | Accepted                                        |
| [020](0020-evidence-based-runtime-selection.md)                         | Evidence-based runtime selection                          | Accepted                                        |
| [021](0021-trpc-for-the-studio-api-no-nestjs.md)                        | tRPC for the Studio API, no NestJS                        | Accepted                                        |
| [022](0022-custom-pratt-parser-expression-grammar.md)                   | Custom Pratt-parser expression grammar                    | Proposed (final decision at M1 exit)            |
| [023](0023-studio-state-command-pattern-store-on-zustand.md)            | Studio state: command-pattern store on Zustand            | Proposed (final decision at the start of M3)    |
| [024](0024-pnpm-as-the-package-manager.md)                              | pnpm as the package manager                               | Accepted                                        |
| [025](0025-local-emulation-strategy-and-the-persistence-package.md)     | Local emulation strategy and the persistence package      | Accepted                                        |
