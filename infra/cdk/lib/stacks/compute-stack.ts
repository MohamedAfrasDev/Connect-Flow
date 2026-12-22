import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import type { PlatformConfig } from "../config.js";
import { handlerCode } from "../lambda-code.js";
import type { DataStack } from "./data-stack.js";

export interface ComputeProps extends cdk.StackProps {
  readonly data: DataStack;
}

/**
 * Every function has its own explicit role (spec section 19 IAM boundaries and
 * the M0 security gate). Roles start with logging only; each phase adds the
 * exact permissions its function needs.
 */
export class ComputeStack extends cdk.Stack {
  readonly controlApi: lambda.Function;
  readonly http: lambda.Function;
  readonly functions: lambda.Function[];

  constructor(scope: Construct, id: string, config: PlatformConfig, props: ComputeProps) {
    super(scope, id, props);

    const make = (name: string, role: iam.Role, env: Record<string, string>) => {
      const fn = new lambda.Function(this, name, {
        runtime: lambda.Runtime.NODEJS_22_X,
        architecture: lambda.Architecture.ARM_64,
        handler: "index.handler",
        code: handlerCode(config, name === "ControlApi" ? "control-api" : "http"),
        role,
        memorySize: 256,
        timeout: cdk.Duration.seconds(15),
        // No VPC on purpose: avoids NAT Gateway cost (spec section 06).
        logGroup: new logs.LogGroup(this, `${name}Logs`, { retention: logs.RetentionDays.ONE_WEEK, removalPolicy: cdk.RemovalPolicy.DESTROY }),
        tracing: lambda.Tracing.ACTIVE,
        environment: {
          POLICY_PROFILE: config.policyProfile,
          APP_VERSION: "0.0.0",
          NODE_OPTIONS: "--enable-source-maps",
          ...env,
        },
        // Reserved concurrency only where the account quota allows (preflight sets the flag).
        reservedConcurrentExecutions: config.useReservedConcurrency ? 10 : undefined,
      });
      return fn;
    };

    const role = (name: string) =>
      new iam.Role(this, `${name}Role`, {
        assumedBy: new iam.ServicePrincipal("lambda.amazonaws.com"),
        managedPolicies: [iam.ManagedPolicy.fromAwsManagedPolicyName("service-role/AWSLambdaBasicExecutionRole")],
      });

    const controlRole = role("ControlApi");
    // Control API: authorized control-plane resources only (ControlPlane table). No decrypt of credentials.
    props.data.tables.ControlPlane.grantReadWriteData(controlRole);
    props.data.key.grantEncryptDecrypt(controlRole);
    controlRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName("AWSXRayDaemonWriteAccess"));
    this.controlApi = make("ControlApi", controlRole, {
      CONTROL_PLANE_TABLE: props.data.tables.ControlPlane.tableName,
    });

    // Plain HTTP handler (health, webhooks, approvals, OAuth callbacks). No data access until M2.
    const httpRole = role("Http");
    httpRole.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName("AWSXRayDaemonWriteAccess"));
    this.http = make("Http", httpRole, {});

    this.functions = [this.controlApi, this.http];
  }
}
