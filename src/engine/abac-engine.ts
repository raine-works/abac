import { ConditionEvaluator } from "@/engine/condition-evaluator";
import { PolicyStore } from "@/engine/policy-store";
import type {
  AccessRequest,
  CombiningAlgorithm,
  DecisionResult,
  Effect,
  Policy,
  PolicyEvaluationDetail,
  RuleEvaluationDetail,
} from "@/types/abac";

export class AbacEngine {
  private policyStore: PolicyStore;
  private conditionEvaluator: ConditionEvaluator;
  private defaultAlgorithm: CombiningAlgorithm;

  constructor(
    policyStore: PolicyStore = new PolicyStore(),
    defaultAlgorithm: CombiningAlgorithm = "deny-overrides",
  ) {
    this.policyStore = policyStore;
    this.conditionEvaluator = new ConditionEvaluator();
    this.defaultAlgorithm = defaultAlgorithm;
  }

  public getStore(): PolicyStore {
    return this.policyStore;
  }

  /**
   * Evaluates an access request against loaded policies.
   */
  public evaluate(request: AccessRequest): DecisionResult {
    const startTime = performance.now();

    // Fill in default environment attributes if missing
    const enrichedRequest: AccessRequest = {
      ...request,
      environment: {
        currentTime: new Date().toISOString(),
        dayOfWeek: new Date().toLocaleDateString("en-US", { weekday: "long" }),
        ...(request.environment || {}),
      },
    };

    const candidatePolicies = this.policyStore.getCandidatePolicies(
      enrichedRequest.resource.type,
      enrichedRequest.action,
    );

    if (candidatePolicies.length === 0) {
      const duration = performance.now() - startTime;
      return {
        decision: "DENY",
        reason: `No matching policies found for resourceType: '${enrichedRequest.resource.type}' and action: '${enrichedRequest.action}'. Default DENY applied.`,
        evaluatedPolicies: [],
        evaluationTimeMs: Number(duration.toFixed(3)),
      };
    }

    const evaluatedPolicies: PolicyEvaluationDetail[] = [];
    let hasAllow = false;
    let hasDeny = false;
    let denyReason = "";
    let allowReason = "";

    for (const policy of candidatePolicies) {
      const evalDetail = this.evaluatePolicy(policy, enrichedRequest);
      evaluatedPolicies.push(evalDetail);

      if (evalDetail.applicable) {
        if (evalDetail.effect === "DENY") {
          hasDeny = true;
          if (!denyReason)
            denyReason = `Denied by policy '${policy.name}' (${policy.id}): ${evalDetail.reason}`;
        } else if (evalDetail.effect === "ALLOW") {
          hasAllow = true;
          if (!allowReason)
            allowReason = `Allowed by policy '${policy.name}' (${policy.id}): ${evalDetail.reason}`;
        }
      }
    }

    const duration = performance.now() - startTime;
    let finalDecision: Effect = "DENY";
    let finalReason = "";

    switch (this.defaultAlgorithm) {
      case "deny-overrides":
        if (hasDeny) {
          finalDecision = "DENY";
          finalReason = denyReason || "Access denied by overriding Deny policy";
        } else if (hasAllow) {
          finalDecision = "ALLOW";
          finalReason = allowReason || "Access granted by matching Allow policy";
        } else {
          finalDecision = "DENY";
          finalReason = "No applicable rules evaluated to ALLOW. Default DENY applied.";
        }
        break;

      case "allow-overrides":
        if (hasAllow) {
          finalDecision = "ALLOW";
          finalReason = allowReason || "Access granted by overriding Allow policy";
        } else if (hasDeny) {
          finalDecision = "DENY";
          finalReason = denyReason || "Access denied by Deny policy";
        } else {
          finalDecision = "DENY";
          finalReason = "No rules met requirements. Default DENY applied.";
        }
        break;

      case "first-applicable": {
        const firstActive = evaluatedPolicies.find((p) => p.applicable);
        if (firstActive) {
          finalDecision = firstActive.effect;
          finalReason = `First applicable policy '${firstActive.policyName}' decided: ${firstActive.effect} (${firstActive.reason})`;
        } else {
          finalDecision = "DENY";
          finalReason = "No policy was applicable. Default DENY applied.";
        }
        break;
      }
    }

    return {
      decision: finalDecision,
      reason: finalReason,
      evaluatedPolicies,
      evaluationTimeMs: Number(duration.toFixed(3)),
    };
  }

  private evaluatePolicy(policy: Policy, request: AccessRequest): PolicyEvaluationDetail {
    const algorithm = policy.combiningAlgorithm || "deny-overrides";
    const ruleResults: RuleEvaluationDetail[] = [];

    let hasRuleAllow = false;
    let hasRuleDeny = false;
    const matchedRuleReasons: string[] = [];

    for (const rule of policy.rules) {
      const condRes = this.conditionEvaluator.evaluate(rule.condition, request);

      const detail: RuleEvaluationDetail = {
        ruleId: rule.id,
        ruleName: rule.name,
        effect: rule.effect,
        conditionMet: condRes.met,
        reason: condRes.reason,
      };
      ruleResults.push(detail);

      if (condRes.met) {
        const nameStr = rule.name ? ` (${rule.name})` : "";
        matchedRuleReasons.push(`[Rule ${rule.id}${nameStr} - ${rule.effect}]: ${condRes.reason}`);
        if (rule.effect === "DENY") {
          hasRuleDeny = true;
        } else if (rule.effect === "ALLOW") {
          hasRuleAllow = true;
        }
      }
    }

    let policyEffect: Effect = "DENY";
    let isApplicable = false;

    if (algorithm === "deny-overrides") {
      if (hasRuleDeny) {
        policyEffect = "DENY";
        isApplicable = true;
      } else if (hasRuleAllow) {
        policyEffect = "ALLOW";
        isApplicable = true;
      }
    } else if (algorithm === "allow-overrides") {
      if (hasRuleAllow) {
        policyEffect = "ALLOW";
        isApplicable = true;
      } else if (hasRuleDeny) {
        policyEffect = "DENY";
        isApplicable = true;
      }
    } else if (algorithm === "first-applicable") {
      const firstMatched = ruleResults.find((r) => r.conditionMet);
      if (firstMatched) {
        policyEffect = firstMatched.effect;
        isApplicable = true;
      }
    }

    return {
      policyId: policy.id,
      policyName: policy.name,
      applicable: isApplicable,
      effect: policyEffect,
      matchedRules: ruleResults,
      reason: isApplicable
        ? matchedRuleReasons.join(" | ")
        : "No rules in policy satisfied the request conditions",
    };
  }
}
