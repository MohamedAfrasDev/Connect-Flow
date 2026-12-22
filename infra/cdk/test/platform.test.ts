import * as cdk from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, expect, it } from "vitest";
import { buildPlatform } from "../lib/platform.js";
import { TABLE_SPECS } from "@connectflow/persistence";

function synth(context: Record<string, unknown> = {}) {
  const app = new cdk.App({ context: { stubAssets: true, ...context } });
  buildPlatform(app);
  const assembly = app.synth();
  return {
    assembly,
    templates: Object.fromEntries(assembly.stacks.map((s) => [s.stackName, Template.fromJSON(s.template)])),
  };
}

describe("preset isolation (amendment A1 #8)", () => {
  it("managed preset contains no native runtime stack or native resources", () => {
    const { assembly, templates } = synth({ preset: "managed" });
    expect(assembly.stacks.map((s) => s.stackName).filter((n) => n.includes("native"))).toEqual([]);

    for (const [name, template] of Object.entries(templates)) {
      const json = JSON.stringify(template.toJSON());
      // No FIFO queues, schedulers or schedule groups anywhere in the managed preset.
      expect(json, name).not.toContain('"FifoQueue":true');
      expect(json, name).not.toContain("AWS::Scheduler::");
      expect(json, name).not.toContain("native-runtime");
    }
  });

  it("experimental preset adds the native runtime stack", () => {
    const { assembly } = synth({ preset: "experimental" });
    expect(assembly.stacks.map((s) => s.stackName)).toContain("connectflow-dev-native-runtime");
  });
});

describe("data stack", () => {
  const { templates } = synth();
  const data = templates["connectflow-dev-data"]!;

  it("creates the five domain tables plus the migrations ledger, on-demand with PITR", () => {
    data.resourceCountIs("AWS::DynamoDB::GlobalTable", TABLE_SPECS.length + 1);
    data.allResourcesProperties("AWS::DynamoDB::GlobalTable", {
      BillingMode: "PAY_PER_REQUEST",
      Replicas: [
        {
          PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
          Region: Match.anyValue(),
          SSESpecification: Match.anyValue(),
        },
      ],
    });
  });

  it("blocks public access and enforces TLS on the artifact bucket", () => {
    data.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      VersioningConfiguration: { Status: "Enabled" },
    });
  });

  it("rotates the single customer-managed key", () => {
    data.resourceCountIs("AWS::KMS::Key", 1);
    data.hasResourceProperties("AWS::KMS::Key", { EnableKeyRotation: true });
  });
});

describe("compute and IAM", () => {
  const { templates } = synth();
  const compute = templates["connectflow-dev-compute"]!;

  it("gives every function its own dedicated role", () => {
    const fns = compute.findResources("AWS::Lambda::Function");
    const roles = Object.values(fns).map((f) => JSON.stringify((f as any).Properties.Role));
    expect(roles.length).toBeGreaterThanOrEqual(2);
    expect(new Set(roles).size).toBe(roles.length);
  });

  it("runs outside any VPC (no NAT cost)", () => {
    for (const fn of Object.values(compute.findResources("AWS::Lambda::Function"))) {
      expect((fn as any).Properties.VpcConfig).toBeUndefined();
    }
  });

  it("does not reserve concurrency unless preflight allows it", () => {
    for (const fn of Object.values(compute.findResources("AWS::Lambda::Function"))) {
      expect((fn as any).Properties.ReservedConcurrentExecutions).toBeUndefined();
    }
    const reserved = synth({ useReservedConcurrency: true }).templates["connectflow-dev-compute"]!;
    for (const fn of Object.values(reserved.findResources("AWS::Lambda::Function"))) {
      expect((fn as any).Properties.ReservedConcurrentExecutions).toBeGreaterThan(0);
    }
  });
});

describe("api", () => {
  const { templates } = synth();
  const api = templates["connectflow-dev-api"]!;

  it("protects the tRPC route with the Cognito JWT authorizer and leaves plain routes open", () => {
    const routes = Object.values(api.findResources("AWS::ApiGatewayV2::Route")).map((r: any) => r.Properties);
    const trpc = routes.find((r) => r.RouteKey.includes("/trpc/"));
    expect(trpc.AuthorizationType).toBe("JWT");
    const health = routes.find((r) => r.RouteKey === "GET /v1/health");
    expect(health.AuthorizationType).toBe("NONE");
  });
});

describe("queues", () => {
  const { templates } = synth();
  const messaging = templates["connectflow-dev-messaging"]!;

  it("sets visibility to six times the consumer timeout plus the batch window and a DLQ with maxReceiveCount >= 5", () => {
    messaging.hasResourceProperties("AWS::SQS::Queue", {
      VisibilityTimeout: 185,
      RedrivePolicy: { maxReceiveCount: 5, deadLetterTargetArn: Match.anyValue() },
    });
  });
});

describe("tags", () => {
  it("tags resources with platform:stack for inventory and cost attribution", () => {
    const { templates } = synth();
    const queue = Object.values(templates["connectflow-dev-messaging"]!.findResources("AWS::SQS::Queue"))[0] as any;
    const keys = (queue.Properties.Tags as Array<{ Key: string; Value: string }>).map((t) => t.Key);
    expect(keys).toEqual(expect.arrayContaining(["platform:stack", "platform:preset", "platform:env"]));
  });
});

describe("config guards", () => {
  it("refuses the dev auth stub outside dev", () => {
    expect(() => synth({ devAuth: true, envName: "demo" })).toThrow(/devAuth/);
    expect(() => synth({ devAuth: true, envName: "prod" })).toThrow(/devAuth/);
    expect(() => synth({ devAuth: true, envName: "dev" })).not.toThrow();
  });

  it("rejects unknown presets", () => {
    expect(() => synth({ preset: "everything" })).toThrow(/preset/);
  });

  it("retains stateful resources outside disposable environments", () => {
    const { templates } = synth({ envName: "prod" });
    const tables = Object.values(
      templates["connectflow-prod-data"]!.findResources("AWS::DynamoDB::GlobalTable"),
    ) as any[];
    expect(tables.every((t) => t.DeletionPolicy === "Retain")).toBe(true);
  });
});
