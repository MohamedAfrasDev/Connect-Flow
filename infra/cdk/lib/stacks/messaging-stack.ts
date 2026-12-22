import * as cdk from "aws-cdk-lib";
import * as events from "aws-cdk-lib/aws-events";
import * as sqs from "aws-cdk-lib/aws-sqs";
import type { Construct } from "constructs";
import { isDisposable, type PlatformConfig } from "../config.js";

/** Router consumer timeout; queue visibility is six times this plus the batching window (spec section 13). */
export const ROUTER_TIMEOUT_SECONDS = 30;
export const ROUTER_BATCH_WINDOW_SECONDS = 5;

export class MessagingStack extends cdk.Stack {
  readonly executionRequests: sqs.Queue;
  readonly executionRequestsDlq: sqs.Queue;
  readonly domainBus: events.EventBus;

  constructor(scope: Construct, id: string, config: PlatformConfig, props?: cdk.StackProps) {
    super(scope, id, props);
    const removal = isDisposable(config) ? cdk.RemovalPolicy.DESTROY : cdk.RemovalPolicy.RETAIN;

    this.executionRequestsDlq = new sqs.Queue(this, "ExecutionRequestsDlq", {
      retentionPeriod: cdk.Duration.days(14),
      enforceSSL: true,
      removalPolicy: removal,
    });
    this.executionRequests = new sqs.Queue(this, "ExecutionRequests", {
      visibilityTimeout: cdk.Duration.seconds(6 * ROUTER_TIMEOUT_SECONDS + ROUTER_BATCH_WINDOW_SECONDS),
      enforceSSL: true,
      removalPolicy: removal,
      // maxReceiveCount of 5 or more so throttled-but-healthy messages do not reach the DLQ (spec section 14).
      deadLetterQueue: { queue: this.executionRequestsDlq, maxReceiveCount: 5 },
    });
    this.domainBus = new events.EventBus(this, "DomainBus", { eventBusName: `connectflow-${config.envName}` });
  }
}
