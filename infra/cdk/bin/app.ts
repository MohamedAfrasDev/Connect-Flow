import * as cdk from "aws-cdk-lib";
import { BOOTSTRAP_QUALIFIER } from "../lib/bootstrap.js";
import { buildPlatform } from "../lib/platform.js";
import { preflightContext } from "../lib/preflight-context.js";

const app = new cdk.App({
  context: {
    "@aws-cdk/core:bootstrapQualifier": BOOTSTRAP_QUALIFIER,
    ...preflightContext({
      account: process.env["CDK_DEFAULT_ACCOUNT"],
      region: process.env["CDK_DEFAULT_REGION"] ?? "ap-southeast-1",
    }),
  },
});
buildPlatform(app);
app.synth();
