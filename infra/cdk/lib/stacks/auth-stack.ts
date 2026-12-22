import * as cdk from "aws-cdk-lib";
import * as cognito from "aws-cdk-lib/aws-cognito";
import type { Construct } from "constructs";
import { isDisposable, type PlatformConfig } from "../config.js";

export class AuthStack extends cdk.Stack {
  readonly userPool: cognito.UserPool;
  readonly client: cognito.UserPoolClient;

  constructor(scope: Construct, id: string, config: PlatformConfig, props?: cdk.StackProps) {
    super(scope, id, props);
    this.userPool = new cognito.UserPool(this, "Users", {
      // Sign-up policy for the public demo is decided in M3/M9; closed until then.
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      autoVerify: { email: true },
      mfa: cognito.Mfa.OPTIONAL,
      mfaSecondFactor: { otp: true, sms: false },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: isDisposable(config) ? cdk.RemovalPolicy.DESTROY : cdk.RemovalPolicy.RETAIN,
    });
    cdk.Validations.of(this.userPool).acknowledge(
      {
        id: "AwsSolutions::AwsSolutions-COG2",
        reason: "Spec leaves MFA optional for the demo; revisit with sign-up in M3.",
      },
      {
        id: "AwsSolutions::AwsSolutions-COG8",
        reason: "The Plus feature plan is billed per user; not justified for this project.",
      },
    );
    this.client = this.userPool.addClient("Studio", {
      generateSecret: false,
      authFlows: { userSrp: true },
      preventUserExistenceErrors: true,
      accessTokenValidity: cdk.Duration.minutes(60),
      refreshTokenValidity: cdk.Duration.days(30),
    });
    new cdk.CfnOutput(this, "UserPoolId", { value: this.userPool.userPoolId });
    new cdk.CfnOutput(this, "UserPoolClientId", { value: this.client.userPoolClientId });
  }
}
