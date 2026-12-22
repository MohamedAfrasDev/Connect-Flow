import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as kms from "aws-cdk-lib/aws-kms";
import * as s3 from "aws-cdk-lib/aws-s3";
import type { Construct } from "constructs";
import { isDisposable, type PlatformConfig } from "../config.js";

export interface TableSpec {
  readonly logicalName: "ControlPlane" | "Executions" | "Credentials" | "Delivery" | "Realtime";
  readonly stream: boolean;
}

/** The five domain tables (spec section 15). GSIs are added additively by the phase that needs them. */
export const TABLE_SPECS: readonly TableSpec[] = [
  { logicalName: "ControlPlane", stream: false },
  { logicalName: "Executions", stream: true },
  { logicalName: "Credentials", stream: false },
  { logicalName: "Delivery", stream: true },
  { logicalName: "Realtime", stream: false },
];

export class DataStack extends cdk.Stack {
  readonly key: kms.Key;
  readonly tables: Record<TableSpec["logicalName"], dynamodb.TableV2>;
  readonly migrations: dynamodb.TableV2;
  readonly artifacts: s3.Bucket;

  constructor(scope: Construct, id: string, config: PlatformConfig, props?: cdk.StackProps) {
    super(scope, id, props);
    const removal = isDisposable(config) ? cdk.RemovalPolicy.DESTROY : cdk.RemovalPolicy.RETAIN;

    // One customer-managed key per environment; credential encryption uses encryption context (section 19).
    this.key = new kms.Key(this, "EnvKey", {
      alias: `alias/connectflow-${config.envName}`,
      enableKeyRotation: true,
      removalPolicy: removal,
      pendingWindow: cdk.Duration.days(7),
    });

    const make = (logicalName: string, stream: boolean) =>
      new dynamodb.TableV2(this, logicalName, {
        partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
        sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
        billing: dynamodb.Billing.onDemand(),
        encryption: dynamodb.TableEncryptionV2.customerManagedKey(this.key),
        pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
        timeToLiveAttribute: "ttl",
        dynamoStream: stream ? dynamodb.StreamViewType.NEW_AND_OLD_IMAGES : undefined,
        removalPolicy: removal,
      });

    const tables = {} as Record<TableSpec["logicalName"], dynamodb.TableV2>;
    for (const spec of TABLE_SPECS) tables[spec.logicalName] = make(spec.logicalName, spec.stream);
    this.tables = tables;

    // Applied-migrations ledger (section 23). Additive migrations only; never rewrite history.
    this.migrations = new dynamodb.TableV2(this, "Migrations", {
      partitionKey: { name: "migrationId", type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      encryption: dynamodb.TableEncryptionV2.customerManagedKey(this.key),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: removal,
    });

    this.artifacts = new s3.Bucket(this, "Artifacts", {
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: this.key,
      bucketKeyEnabled: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      removalPolicy: removal,
      autoDeleteObjects: isDisposable(config),
      lifecycleRules: [
        // Execution artifacts are cleanup, not scheduling. Definition artifacts are never expired here.
        {
          id: "expire-execution-artifacts",
          prefix: "organizations/",
          tagFilters: { "platform:artifact-class": "execution" },
          expiration: cdk.Duration.days(config.policyProfile === "benchmark" ? 1 : 7),
        },
        { id: "abort-multipart", abortIncompleteMultipartUploadAfter: cdk.Duration.days(1) },
        { id: "expire-noncurrent", noncurrentVersionExpiration: cdk.Duration.days(30) },
      ],
    });
  }
}
