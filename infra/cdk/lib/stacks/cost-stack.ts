import * as cdk from "aws-cdk-lib";
import * as budgets from "aws-cdk-lib/aws-budgets";
import * as ssm from "aws-cdk-lib/aws-ssm";
import type { Construct } from "constructs";
import type { PlatformConfig } from "../config.js";

export class CostStack extends cdk.Stack {
  readonly killSwitch: ssm.StringParameter;

  constructor(scope: Construct, id: string, config: PlatformConfig, props?: cdk.StackProps) {
    super(scope, id, props);

    // Emergency stop (spec section 24): admission rejects and workers stop starting attempts when "on".
    this.killSwitch = new ssm.StringParameter(this, "KillSwitch", {
      parameterName: `/connectflow/${config.envName}/kill-switch`,
      stringValue: "off",
      description: "Set to 'on' to stop admission of new executions and disable schedulers",
    });

    if (config.budgetEmail) {
      // Alerts at 25, 50 and 80 percent. Budgets alert but never stop spend (spec section 24).
      new budgets.CfnBudget(this, "Budget", {
        budget: {
          budgetName: `connectflow-${config.envName}`,
          budgetType: "COST",
          timeUnit: "MONTHLY",
          budgetLimit: { amount: 150, unit: "USD" },
        },
        notificationsWithSubscribers: [25, 50, 80].map((threshold) => ({
          notification: {
            notificationType: "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold,
            thresholdType: "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: config.budgetEmail as string }],
        })),
      });
    }
  }
}
