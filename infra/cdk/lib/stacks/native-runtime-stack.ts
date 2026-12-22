import * as cdk from "aws-cdk-lib";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";
import type { PlatformConfig } from "../config.js";

/**
 * Experimental native runtime. Instantiated ONLY for `preset=experimental`
 * (amendment A1 #8). M6 adds the FIFO command queue, task queues, orchestrator,
 * workers, recovery and capacity jobs. M0 holds a single marker parameter so
 * the stack is deployable.
 */
export class NativeRuntimeStack extends cdk.Stack {
  constructor(scope: Construct, id: string, config: PlatformConfig, props?: cdk.StackProps) {
    super(scope, id, props);
    new ssm.StringParameter(this, "Marker", {
      parameterName: `/connectflow/${config.envName}/native-runtime/status`,
      stringValue: "placeholder-m0",
    });
  }
}
