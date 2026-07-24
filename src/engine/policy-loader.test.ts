import { describe, expect, it } from "bun:test";
import { PolicyLoader } from "@/engine/policy-loader";

describe("PolicyLoader Inline Tests", () => {
  it("should parse valid YAML policy string", () => {
    const yaml = `
id: test-policy
name: Test Policy
rules:
  - id: r1
    effect: ALLOW
    condition:
      attribute: subject.role
      operator: equals
      value: admin
`;
    const policy = PolicyLoader.parseYamlString(yaml);
    expect(policy.id).toBe("test-policy");
    expect(policy.name).toBe("Test Policy");
    expect(policy.rules.length).toBe(1);
    expect(policy.rules[0].effect).toBe("ALLOW");
  });

  it("should throw error on missing required fields", () => {
    const invalidYaml = `
id: invalid-policy
# Missing name and rules
`;
    expect(() => PolicyLoader.parseYamlString(invalidYaml)).toThrow();
  });

  it("should load policies from a directory", async () => {
    const policies = await PolicyLoader.loadDirectory("policies");
    expect(policies.length).toBeGreaterThan(0);
    expect(policies.some((p) => p.id === "document-access-policy")).toBeTrue();
  });
});
