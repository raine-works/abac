import type { AccessRequest, AtomicCondition, CompoundCondition, Condition } from "@/types/abac";

/**
 * Safely resolves nested property paths (e.g. "subject.attributes.clearance" or "resource.department")
 */
export function getAttributeValue(obj: Record<string, any>, path: string): any {
  if (!obj || !path) return undefined;

  const parts = path.split(".");
  let current: any = obj;

  for (const part of parts) {
    if (current === null || current === undefined) {
      return undefined;
    }
    // Support searching inside attributes dictionary or top-level properties
    if (
      typeof current === "object" &&
      !(part in current) &&
      current.attributes &&
      part in current.attributes
    ) {
      current = current.attributes[part];
    } else {
      current = current[part];
    }
  }

  return current;
}

export class ConditionEvaluator {
  /**
   * Evaluates a Condition (Atomic or Compound) against an AccessRequest context.
   */
  public evaluate(condition: Condition, context: AccessRequest): { met: boolean; reason: string } {
    if (this.isCompoundCondition(condition)) {
      return this.evaluateCompound(condition, context);
    }
    return this.evaluateAtomic(condition, context);
  }

  private isCompoundCondition(cond: Condition): cond is CompoundCondition {
    return "allOf" in cond || "anyOf" in cond || "noneOf" in cond;
  }

  private evaluateAtomic(
    cond: AtomicCondition,
    context: AccessRequest,
  ): { met: boolean; reason: string } {
    const leftVal = getAttributeValue(context as unknown as Record<string, any>, cond.attribute);

    // If dynamic targetAttribute is specified, resolve its value from context
    let rightVal = cond.value;
    if (cond.targetAttribute) {
      rightVal = getAttributeValue(context as unknown as Record<string, any>, cond.targetAttribute);
    }

    const met = this.compareValues(leftVal, cond.operator, rightVal);
    const reason = met
      ? `Condition met: [${cond.attribute} = ${JSON.stringify(leftVal)}] ${cond.operator} [${
          cond.targetAttribute
            ? `${cond.targetAttribute} (${JSON.stringify(rightVal)})`
            : JSON.stringify(rightVal)
        }]`
      : `Condition failed: [${cond.attribute} = ${JSON.stringify(leftVal)}] ${cond.operator} [${
          cond.targetAttribute
            ? `${cond.targetAttribute} (${JSON.stringify(rightVal)})`
            : JSON.stringify(rightVal)
        }]`;

    return { met, reason };
  }

  private evaluateCompound(
    cond: CompoundCondition,
    context: AccessRequest,
  ): { met: boolean; reason: string } {
    // AllOf (AND logic)
    if (cond.allOf && cond.allOf.length > 0) {
      for (const subCond of cond.allOf) {
        const res = this.evaluate(subCond, context);
        if (!res.met) {
          return { met: false, reason: `allOf failed: ${res.reason}` };
        }
      }
    }

    // AnyOf (OR logic)
    if (cond.anyOf && cond.anyOf.length > 0) {
      let anyMet = false;
      const reasons: string[] = [];
      for (const subCond of cond.anyOf) {
        const res = this.evaluate(subCond, context);
        if (res.met) {
          anyMet = true;
          break;
        }
        reasons.push(res.reason);
      }
      if (!anyMet) {
        return { met: false, reason: `anyOf failed: [${reasons.join(" ; ")}]` };
      }
    }

    // NoneOf (NOT logic)
    if (cond.noneOf && cond.noneOf.length > 0) {
      for (const subCond of cond.noneOf) {
        const res = this.evaluate(subCond, context);
        if (res.met) {
          return { met: false, reason: `noneOf failed (condition was true): ${res.reason}` };
        }
      }
    }

    return { met: true, reason: "All compound conditions satisfied" };
  }

  private compareValues(left: any, operator: string, right: any): boolean {
    if (left === undefined && operator !== "notEquals") {
      return false;
    }

    switch (operator) {
      case "equals":
      case "equalsAttribute":
        return left === right;

      case "notEquals":
        return left !== right;

      case "greaterThan":
        return this.parseComparable(left) > this.parseComparable(right);

      case "greaterThanOrEqual":
        return this.parseComparable(left) >= this.parseComparable(right);

      case "lessThan":
        return this.parseComparable(left) < this.parseComparable(right);

      case "lessThanOrEqual":
        return this.parseComparable(left) <= this.parseComparable(right);

      case "in":
      case "inAttribute":
        if (Array.isArray(right)) {
          return right.includes(left);
        }
        if (typeof right === "string") {
          return right.includes(String(left));
        }
        return false;

      case "notIn":
        if (Array.isArray(right)) {
          return !right.includes(left);
        }
        return true;

      case "contains":
      case "containsAttribute":
        if (Array.isArray(left)) {
          return left.includes(right);
        }
        if (typeof left === "string") {
          return left.includes(String(right));
        }
        return false;

      case "containsAny":
        if (Array.isArray(left) && Array.isArray(right)) {
          return left.some((item) => right.includes(item));
        }
        return false;

      case "containsAll":
        if (Array.isArray(left) && Array.isArray(right)) {
          return right.every((item) => left.includes(item));
        }
        return false;

      case "startsWith":
        return typeof left === "string" && typeof right === "string" && left.startsWith(right);

      case "endsWith":
        return typeof left === "string" && typeof right === "string" && left.endsWith(right);

      case "regex":
        if (typeof left !== "string") return false;
        try {
          const reg = new RegExp(right);
          return reg.test(left);
        } catch {
          return false;
        }

      default:
        return false;
    }
  }

  private parseComparable(val: any): any {
    if (val === null || val === undefined) return 0;
    // Check if valid date string
    if (typeof val === "string" && !Number.isNaN(Date.parse(val)) && val.includes("T")) {
      return new Date(val).getTime();
    }
    if (typeof val === "number") return val;
    return String(val);
  }
}
