import * as cdk from "aws-cdk-lib";
import { AwsSolutionsChecks } from "cdk-nag";
import type { Construct } from "constructs";
import { readConfig, type PlatformConfig } from "./config.js";
import { ApiStack } from "./stacks/api-stack.js";
import { AuthStack } from "./stacks/auth-stack.js";
import { ComputeStack } from "./stacks/compute-stack.js";
import { CostStack } from "./stacks/cost-stack.js";
import { DataStack } from "./stacks/data-stack.js";
import { ManagedRuntimeStack } from "./stacks/managed-runtime-stack.js";
import { MessagingStack } from "./stacks/messaging-stack.js";
import { NativeRuntimeStack } from "./stacks/native-runtime-stack.js";
import { ObservabilityStack } from "./stacks/observability-stack.js";

/** Builds every stack for the chosen preset. Returns the config used. */
export function buildPlatform(app: Construct): PlatformConfig {
  const config = readConfig(app);
  const prefix = `connectflow-${config.envName}`;
  const env = {
    account: process.env["CDK_DEFAULT_ACCOUNT"],
    region: process.env["CDK_DEFAULT_REGION"] ?? "ap-southeast-1",
  };

  const data = new DataStack(app, `${prefix}-data`, config, { env });
  const auth = new AuthStack(app, `${prefix}-auth`, config, { env });
  new MessagingStack(app, `${prefix}-messaging`, config, { env });
  const compute = new ComputeStack(app, `${prefix}-compute`, config, { env, data });
  const api = new ApiStack(app, `${prefix}-api`, config, { env, auth, compute });
  new ObservabilityStack(app, `${prefix}-observability`, config, { env, compute, api });
  new ManagedRuntimeStack(app, `${prefix}-managed-runtime`, config, { env });
  new CostStack(app, `${prefix}-cost`, config, { env });

  // The native runtime is opt-in. The managed preset must contain none of it (amendment A1 #8).
  if (config.preset === "experimental") {
    new NativeRuntimeStack(app, `${prefix}-native-runtime`, config, { env });
  }

  // Static security review (M0-65). Unacknowledged findings fail the synth.
  cdk.Validations.of(app).addPlugins(new AwsSolutionsChecks(app));

  // Cost attribution tags on every resource (spec sections 22 and 24).
  cdk.Tags.of(app).add("platform:stack", prefix);
  cdk.Tags.of(app).add("platform:preset", config.preset);
  cdk.Tags.of(app).add("platform:env", config.envName);
  return config;
}
