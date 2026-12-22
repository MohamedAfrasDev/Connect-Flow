import * as cdk from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as actions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as sns from "aws-cdk-lib/aws-sns";
import type { Construct } from "constructs";
import type { PlatformConfig } from "../config.js";
import type { ApiStack } from "./api-stack.js";
import type { ComputeStack } from "./compute-stack.js";

export interface ObservabilityProps extends cdk.StackProps {
  readonly compute: ComputeStack;
  readonly api: ApiStack;
}

export class ObservabilityStack extends cdk.Stack {
  readonly alarmTopic: sns.Topic;

  constructor(scope: Construct, id: string, config: PlatformConfig, props: ObservabilityProps) {
    super(scope, id, props);
    this.alarmTopic = new sns.Topic(this, "Alarms", { enforceSSL: true });
    const action = new actions.SnsAction(this.alarmTopic);

    for (const fn of props.compute.functions) {
      const alarm = new cloudwatch.Alarm(this, `${fn.node.id}Errors`, {
        metric: fn.metricErrors({ period: cdk.Duration.minutes(5) }),
        threshold: 1,
        evaluationPeriods: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
        alarmDescription: `Errors in ${fn.node.id}`,
      });
      alarm.addAlarmAction(action);
    }

    const api5xx = new cloudwatch.Metric({
      namespace: "AWS/ApiGateway",
      metricName: "5xx",
      dimensionsMap: { ApiId: props.api.httpApi.apiId },
      statistic: "Sum",
      period: cdk.Duration.minutes(5),
    });
    new cloudwatch.Alarm(this, "Api5xx", {
      metric: api5xx,
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(action);

    const dashboard = new cloudwatch.Dashboard(this, "Dashboard", { dashboardName: `connectflow-${config.envName}` });
    dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: "Lambda errors",
        left: props.compute.functions.map((f) => f.metricErrors()),
      }),
      new cloudwatch.GraphWidget({
        title: "Lambda duration p95",
        left: props.compute.functions.map((f) => f.metricDuration({ statistic: "p95" })),
      }),
      new cloudwatch.GraphWidget({ title: "API 5xx", left: [api5xx] }),
    );
  }
}

export type { apigw };
