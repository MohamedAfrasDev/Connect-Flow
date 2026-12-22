// Usage: pnpm cleanup [env]  Lists resources tagged platform:stack. Read-only; deletes nothing.
import { GetResourcesCommand, ResourceGroupsTaggingAPIClient } from "@aws-sdk/client-resource-groups-tagging-api";

const envName = process.argv[2] ?? "dev";
const region = process.env["AWS_REGION"] ?? "ap-southeast-1";
const client = new ResourceGroupsTaggingAPIClient({ region });

let token: string | undefined;
let total = 0;
do {
  const page = await client.send(
    new GetResourcesCommand({
      TagFilters: [{ Key: "platform:stack", Values: [`connectflow-${envName}`] }],
      ...(token ? { PaginationToken: token } : {}),
    }),
  );
  for (const resource of page.ResourceTagMappingList ?? []) {
    console.log(resource.ResourceARN);
    total += 1;
  }
  token = page.PaginationToken || undefined;
} while (token);

console.log(`\n${total} resource(s) tagged connectflow-${envName} in ${region}.`);
console.log(`To remove them: pnpm --filter @connectflow/cdk exec cdk destroy --all -c envName=${envName}`);
console.log("Untagged or retained resources are not listed here.");
