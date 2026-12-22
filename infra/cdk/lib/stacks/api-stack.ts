import * as cdk from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import * as authorizers from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";
import type { PlatformConfig } from "../config.js";
import type { AuthStack } from "./auth-stack.js";
import type { ComputeStack } from "./compute-stack.js";

export interface ApiProps extends cdk.StackProps {
  readonly auth: AuthStack;
  readonly compute: ComputeStack;
}

export class ApiStack extends cdk.Stack {
  readonly httpApi: apigw.HttpApi;

  constructor(scope: Construct, id: string, config: PlatformConfig, props: ApiProps) {
    super(scope, id, props);

    const authorizer = new authorizers.HttpJwtAuthorizer(
      "CognitoJwt",
      `https://cognito-idp.${this.region}.amazonaws.com/${props.auth.userPool.userPoolId}`,
      { jwtAudience: [props.auth.client.userPoolClientId] },
    );

    this.httpApi = new apigw.HttpApi(this, "Api", {
      apiName: `connectflow-${config.envName}`,
      corsPreflight: {
        allowOrigins: ["http://localhost:3000"],
        allowMethods: [apigw.CorsHttpMethod.GET, apigw.CorsHttpMethod.POST, apigw.CorsHttpMethod.OPTIONS],
        allowHeaders: ["content-type", "authorization", "x-correlation-id", "traceparent"],
        maxAge: cdk.Duration.hours(1),
      },
    });

    const control = new integrations.HttpLambdaIntegration("ControlApi", props.compute.controlApi);
    const plain = new integrations.HttpLambdaIntegration("Http", props.compute.http);

    // Authenticated tRPC control API.
    this.httpApi.addRoutes({
      path: "/trpc/{proxy+}",
      methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST],
      integration: control,
      authorizer,
    });
    const open: apigw.HttpRoute[] = [];
    // Unauthenticated plain routes: each verifies its own credential (signature, signed link) in its handler.
    open.push(...this.httpApi.addRoutes({ path: "/v1/health", methods: [apigw.HttpMethod.GET], integration: plain }));
    open.push(
      ...this.httpApi.addRoutes({
        path: "/v1/webhooks/{publicId}",
        methods: [apigw.HttpMethod.POST],
        integration: plain,
      }),
    );
    open.push(
      ...this.httpApi.addRoutes({
        path: "/v1/approvals/{id}/decision",
        methods: [apigw.HttpMethod.POST],
        integration: plain,
      }),
    );
    open.push(
      ...this.httpApi.addRoutes({
        path: "/v1/oauth/{provider}/callback",
        methods: [apigw.HttpMethod.GET],
        integration: plain,
      }),
    );

    for (const route of open) {
      cdk.Validations.of(route).acknowledge({
        id: "AwsSolutions::AwsSolutions-APIG4",
        reason: "Intentionally public: health check, or a route whose handler verifies a signature or signed link.",
      });
    }

    const accessLogs = new logs.LogGroup(this, "AccessLogs", { retention: logs.RetentionDays.ONE_WEEK });
    const stage = this.httpApi.defaultStage?.node.defaultChild as apigw.CfnStage;
    stage.accessLogSettings = {
      destinationArn: accessLogs.logGroupArn,
      format: JSON.stringify({
        requestId: "$context.requestId",
        routeKey: "$context.routeKey",
        status: "$context.status",
        latencyMs: "$context.responseLatency",
        integrationError: "$context.integrationErrorMessage",
      }),
    };
    stage.defaultRouteSettings = { throttlingBurstLimit: 50, throttlingRateLimit: 25 };

    new cdk.CfnOutput(this, "ApiUrl", { value: this.httpApi.apiEndpoint });
  }
}
