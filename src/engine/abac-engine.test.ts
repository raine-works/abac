import { beforeAll, describe, expect, it } from "bun:test";
import { AbacEngine } from "@/engine/abac-engine";
import { PolicyLoader } from "@/engine/policy-loader";
import { PolicyStore } from "@/engine/policy-store";
import type { AccessRequest, Policy } from "@/types/abac";

describe("AbacEngine Inline Tests", () => {
  let engine: AbacEngine;

  beforeAll(async () => {
    const store = new PolicyStore();
    const policies = await PolicyLoader.loadDirectory("policies");
    store.loadPolicies(policies);
    engine = new AbacEngine(store);
  });

  describe("Document Access Policy Evaluation", () => {
    it("should DENY access to TOP_SECRET document when outside office network", () => {
      const request: AccessRequest = {
        subject: {
          id: "user-1",
          department: "Engineering",
          clearanceLevel: 5,
        },
        resource: {
          id: "doc-99",
          type: "document",
          department: "Engineering",
          classification: "TOP_SECRET",
          classificationLevel: 5,
        },
        action: "read",
        environment: {
          isOfficeNetwork: false,
          mfaVerified: true,
        },
      };

      const result = engine.evaluate(request);
      expect(result.decision).toBe("DENY");
      expect(result.reason).toContain("deny-untrusted-network-top-secret");
    });

    it("should ALLOW access to document owner even if department differs", () => {
      const request: AccessRequest = {
        subject: {
          id: "alice-123",
          department: "Marketing",
          clearanceLevel: 1,
        },
        resource: {
          id: "doc-101",
          type: "document",
          ownerId: "alice-123",
          department: "Engineering",
          classification: "INTERNAL",
          classificationLevel: 3,
        },
        action: "read",
        environment: {
          isOfficeNetwork: true,
          mfaVerified: true,
        },
      };

      const result = engine.evaluate(request);
      expect(result.decision).toBe("ALLOW");
    });

    it("should ALLOW access when clearance level >= classification level in same department", () => {
      const request: AccessRequest = {
        subject: {
          id: "bob-456",
          department: "Security",
          clearanceLevel: 4,
        },
        resource: {
          id: "doc-202",
          type: "document",
          ownerId: "charlie-789",
          department: "Security",
          classification: "CONFIDENTIAL",
          classificationLevel: 3,
        },
        action: "read",
        environment: {
          isOfficeNetwork: true,
          mfaVerified: true,
        },
      };

      const result = engine.evaluate(request);
      expect(result.decision).toBe("ALLOW");
    });
  });

  describe("Healthcare Patient Record Policy", () => {
    it("should DENY cross-tenant patient record access", () => {
      const request: AccessRequest = {
        subject: {
          id: "dr-smith",
          roles: ["DOCTOR"],
          tenantId: "hospital-a",
        },
        resource: {
          id: "patient-77",
          type: "patient_record",
          assignedDoctorId: "dr-smith",
          tenantId: "hospital-b",
        },
        action: "read",
      };

      const result = engine.evaluate(request);
      expect(result.decision).toBe("DENY");
      expect(result.reason).toContain("deny-cross-tenant-patient-data");
    });

    it("should ALLOW emergency override for any healthcare worker in emergency mode", () => {
      const request: AccessRequest = {
        subject: {
          id: "paramedic-1",
          tenantId: "hospital-a",
        },
        resource: {
          id: "patient-77",
          type: "patient_record",
          tenantId: "hospital-a",
        },
        action: "read",
        environment: {
          isEmergencyMode: true,
        },
      };

      const result = engine.evaluate(request);
      expect(result.decision).toBe("ALLOW");
    });
  });

  describe("Combining Algorithms", () => {
    const policyAllow: Policy = {
      id: "p-allow",
      name: "Allow Policy",
      rules: [
        {
          id: "r1",
          effect: "ALLOW",
          condition: { attribute: "subject.id", operator: "equals", value: "user-1" },
        },
      ],
    };

    const policyDeny: Policy = {
      id: "p-deny",
      name: "Deny Policy",
      rules: [
        {
          id: "r2",
          effect: "DENY",
          condition: { attribute: "subject.id", operator: "equals", value: "user-1" },
        },
      ],
    };

    it("deny-overrides algorithm should prioritize DENY over ALLOW", () => {
      const store = new PolicyStore();
      store.addPolicy(policyAllow);
      store.addPolicy(policyDeny);
      const customEngine = new AbacEngine(store, "deny-overrides");

      const res = customEngine.evaluate({
        subject: { id: "user-1" },
        resource: { id: "res-1", type: "any" },
        action: "read",
      });

      expect(res.decision).toBe("DENY");
    });

    it("allow-overrides algorithm should prioritize ALLOW over DENY", () => {
      const store = new PolicyStore();
      store.addPolicy(policyAllow);
      store.addPolicy(policyDeny);
      const customEngine = new AbacEngine(store, "allow-overrides");

      const res = customEngine.evaluate({
        subject: { id: "user-1" },
        resource: { id: "res-1", type: "any" },
        action: "read",
      });

      expect(res.decision).toBe("ALLOW");
    });
  });

  describe("Scalability & Performance Benchmark", () => {
    it("should evaluate 10,000 requests across 1,000 policies in sub-500ms", () => {
      const perfStore = new PolicyStore();
      const mockPolicies: Policy[] = [];
      for (let i = 0; i < 1000; i++) {
        mockPolicies.push({
          id: `pol-${i}`,
          name: `Generated Policy ${i}`,
          priority: i,
          target: {
            resourceType: `resource_type_${i % 20}`,
            action: ["read", "write"],
          },
          rules: [
            {
              id: `rule-${i}-1`,
              effect: i % 2 === 0 ? "ALLOW" : "DENY",
              condition: {
                attribute: "subject.clearanceLevel",
                operator: "greaterThanOrEqual",
                value: 3,
              },
            },
          ],
        });
      }

      perfStore.loadPolicies(mockPolicies);
      const perfEngine = new AbacEngine(perfStore);

      const request: AccessRequest = {
        subject: { id: "user-perf", clearanceLevel: 4 },
        resource: { id: "res-123", type: "resource_type_5" },
        action: "read",
      };

      const iterations = 10000;
      const start = performance.now();
      for (let i = 0; i < iterations; i++) {
        perfEngine.evaluate(request);
      }
      const totalMs = performance.now() - start;

      expect(totalMs).toBeLessThan(500);
    });
  });
});
