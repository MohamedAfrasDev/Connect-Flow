# @connectflow/policy

Policy profiles, quotas and the kill-switch flag contract.

**Purity rule:** this package never imports an AWS SDK, `node:*` built-ins or Lambda types (enforced by lint). It must also run in a browser Web Worker.

See [docs/plan](../../docs/plan/README.md).
