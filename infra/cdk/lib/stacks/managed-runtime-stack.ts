import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import type { Construct } from "constructs";
import type { PlatformConfig } from "../config.js";

/**
 * Step Functions managed runtime. M0 only creates the pre-approved execution
 * role that the deployment handler may pass (spec sections 12 and 19). Users
 * never supply a role or an ARN. M2 adds Lambda invoke permissions scoped to
 * the allowlisted, version-qualified connector and evaluator ARNs.
 */
export class ManagedRuntimeStack extends cdk.Stack {
  readonly executionRole: iam.Role;

  constructor(scope: Construct, id: string, _config: PlatformConfig, props?: cdk.StackProps) {
    super(scope, id, props);
    this.executionRole = new iam.Role(this, "StateMachineExecutionRole", {
      assumedBy: new iam.ServicePrincipal("states.amazonaws.com"),
      description: "Pre-approved execution role for platform-owned state machines",
    });
    new cdk.CfnOutput(this, "ExecutionRoleArn", { value: this.executionRole.roleArn });
  }
}
