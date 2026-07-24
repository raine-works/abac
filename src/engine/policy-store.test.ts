import { describe, expect, it } from "bun:test";
import { PolicyStore } from "@/engine/policy-store";
import type { Policy } from "@/types/abac";

describe("PolicyStore Inline Tests", () => {
  it("should index and retrieve candidate policies by resource type and action", () => {
    const store = new PolicyStore();

    const policyDoc: Policy = {
      id: "pol-doc",
      name: "Doc Policy",
      priority: 10,
      target: {
        resourceType: "document",
        action: ["read", "write"],
      },
      rules: [],
    };

    const policyWildcard: Policy = {
      id: "pol-wildcard",
      name: "Wildcard Policy",
      priority: 5,
      target: {
        resourceType: "*",
      },
      rules: [],
    };

    store.addPolicy(policyDoc);
    store.addPolicy(policyWildcard);

    const candidatesDocRead = store.getCandidatePolicies("document", "read");
    expect(candidatesDocRead.length).toBe(2);
    expect(candidatesDocRead[0].id).toBe("pol-doc"); // Higher priority first

    const candidatesOther = store.getCandidatePolicies("other_type", "read");
    expect(candidatesOther.length).toBe(1);
    expect(candidatesOther[0].id).toBe("pol-wildcard");
  });

  it("should clear policies and reset indexes", () => {
    const store = new PolicyStore();
    store.addPolicy({ id: "p1", name: "P1", rules: [] });
    expect(store.getAllPolicies().length).toBe(1);

    store.clear();
    expect(store.getAllPolicies().length).toBe(0);
  });
});
