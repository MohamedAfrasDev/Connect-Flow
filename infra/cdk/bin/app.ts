import * as cdk from "aws-cdk-lib";
import { buildPlatform } from "../lib/platform.js";

const app = new cdk.App();
buildPlatform(app);
app.synth();
