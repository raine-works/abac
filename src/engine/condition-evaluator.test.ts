import { describe, expect, it } from "bun:test";
import { ConditionEvaluator, getAttributeValue } from "@/engine/condition-evaluator";
import type { AccessRequest } from "@/types/abac";

describe("ConditionEvaluator Inline Tests", () => {
  const evaluator = new ConditionEvaluator();

  const dummyContext: AccessRequest = {
    subject: {
      id: "alice",
      department: "Finance",
      clearanceLevel: 4,
      roles: ["MANAGER", "AUDITOR"],
      attributes: {
        location: "NYC",
      },
    },
    resource: {
      id: "doc-1",
      type: "report",
      ownerId: "alice",
      department: "Finance",
      classificationLevel: 3,
      tags: ["confidential", "finance"],
    },
    action: "read",
    environment: {
      isOfficeNetwork: true,
      currentTime: "2026-07-24T10:00:00Z",
    },
  };

  describe("getAttributeValue utility", () => {
    it("should resolve direct properties", () => {
      expect(getAttributeValue(dummyContext as any, "subject.department")).toBe("Finance");
      expect(getAttributeValue(dummyContext as any, "resource.type")).toBe("report");
    });

    it("should resolve attributes object fallback", () => {
      expect(getAttributeValue(dummyContext as any, "subject.location")).toBe("NYC");
    });

    it("should return undefined for non-existent paths", () => {
      expect(getAttributeValue(dummyContext as any, "subject.unknown.prop")).toBeUndefined();
    });
  });

  describe("Atomic Operators", () => {
    it("equals / notEquals", () => {
      expect(
        evaluator.evaluate(
          { attribute: "subject.department", operator: "equals", value: "Finance" },
          dummyContext,
        ).met,
      ).toBeTrue();
      expect(
        evaluator.evaluate(
          { attribute: "subject.department", operator: "notEquals", value: "HR" },
          dummyContext,
        ).met,
      ).toBeTrue();
    });

    it("greaterThan / greaterThanOrEqual", () => {
      expect(
        evaluator.evaluate(
          { attribute: "subject.clearanceLevel", operator: "greaterThan", value: 3 },
          dummyContext,
        ).met,
      ).toBeTrue();
      expect(
        evaluator.evaluate(
          { attribute: "subject.clearanceLevel", operator: "greaterThanOrEqual", value: 4 },
          dummyContext,
        ).met,
      ).toBeTrue();
    });

    it("in / notIn", () => {
      expect(
        evaluator.evaluate(
          { attribute: "subject.department", operator: "in", value: ["Finance", "Legal"] },
          dummyContext,
        ).met,
      ).toBeTrue();
      expect(
        evaluator.evaluate(
          { attribute: "subject.department", operator: "notIn", value: ["HR", "IT"] },
          dummyContext,
        ).met,
      ).toBeTrue();
    });

    it("contains / containsAny / containsAll", () => {
      expect(
        evaluator.evaluate(
          { attribute: "subject.roles", operator: "contains", value: "MANAGER" },
          dummyContext,
        ).met,
      ).toBeTrue();
      expect(
        evaluator.evaluate(
          { attribute: "subject.roles", operator: "containsAny", value: ["ADMIN", "MANAGER"] },
          dummyContext,
        ).met,
      ).toBeTrue();
      expect(
        evaluator.evaluate(
          { attribute: "subject.roles", operator: "containsAll", value: ["MANAGER", "AUDITOR"] },
          dummyContext,
        ).met,
      ).toBeTrue();
    });

    it("equalsAttribute (dynamic value comparison)", () => {
      expect(
        evaluator.evaluate(
          {
            attribute: "subject.department",
            operator: "equalsAttribute",
            targetAttribute: "resource.department",
          },
          dummyContext,
        ).met,
      ).toBeTrue();
      expect(
        evaluator.evaluate(
          {
            attribute: "subject.id",
            operator: "equalsAttribute",
            targetAttribute: "resource.ownerId",
          },
          dummyContext,
        ).met,
      ).toBeTrue();
    });

    it("regex operator", () => {
      expect(
        evaluator.evaluate(
          { attribute: "subject.department", operator: "regex", value: "^Fin.*" },
          dummyContext,
        ).met,
      ).toBeTrue();
    });
  });

  describe("Compound Conditions", () => {
    it("allOf (AND logic)", () => {
      const res = evaluator.evaluate(
        {
          allOf: [
            { attribute: "subject.department", operator: "equals", value: "Finance" },
            { attribute: "subject.clearanceLevel", operator: "greaterThan", value: 2 },
          ],
        },
        dummyContext,
      );
      expect(res.met).toBeTrue();
    });

    it("anyOf (OR logic)", () => {
      const res = evaluator.evaluate(
        {
          anyOf: [
            { attribute: "subject.department", operator: "equals", value: "IT" },
            { attribute: "subject.clearanceLevel", operator: "greaterThan", value: 2 },
          ],
        },
        dummyContext,
      );
      expect(res.met).toBeTrue();
    });

    it("noneOf (NOT logic)", () => {
      const res = evaluator.evaluate(
        {
          noneOf: [{ attribute: "subject.department", operator: "equals", value: "Marketing" }],
        },
        dummyContext,
      );
      expect(res.met).toBeTrue();
    });
  });
});
