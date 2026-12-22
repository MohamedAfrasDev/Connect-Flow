import { InMemoryItemStore } from "@connectflow/persistence";
import { describe, expect, it } from "vitest";
import { createLocalDynamoClient } from "../src/repositories/local-client.js";
import { itemStoreContract } from "./item-store.contract.js";

itemStoreContract("in-memory", () => new InMemoryItemStore());

describe("local DynamoDB client", () => {
  it("refuses a host that is not this machine", () => {
    expect(() => createLocalDynamoClient("https://dynamodb.ap-southeast-1.amazonaws.com")).toThrow(/this machine/);
    expect(() => createLocalDynamoClient("http://localhost:8000")).not.toThrow();
  });
});
