export type Effect = "ALLOW" | "DENY";

export type CombiningAlgorithm = "deny-overrides" | "allow-overrides" | "first-applicable";

export type ComparisonOperator =
  | "equals"
  | "notEquals"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "lessThan"
  | "lessThanOrEqual"
  | "in"
  | "notIn"
  | "contains"
  | "containsAny"
  | "containsAll"
  | "startsWith"
  | "endsWith"
  | "regex"
  // Dynamic attribute comparison operators (compares subject attribute to resource attribute)
  | "equalsAttribute"
  | "inAttribute"
  | "containsAttribute";

export interface AtomicCondition {
  /** Property path e.g. "subject.department", "resource.classification", "environment.currentTime" */
  attribute: string;
  operator: ComparisonOperator;
  /** Fixed value for comparison */
  value?: any;
  /** Target property path for dynamic evaluation e.g. "resource.ownerId" */
  targetAttribute?: string;
}

export interface CompoundCondition {
  allOf?: Condition[];
  anyOf?: Condition[];
  noneOf?: Condition[];
}

export type Condition = AtomicCondition | CompoundCondition;

export interface Rule {
  id: string;
  name?: string;
  description?: string;
  effect: Effect;
  condition: Condition;
}

export interface PolicyTarget {
  resourceType?: string | string[];
  action?: string | string[];
}

export interface Policy {
  id: string;
  name: string;
  description?: string;
  priority?: number; // Higher number = higher priority
  target?: PolicyTarget;
  combiningAlgorithm?: CombiningAlgorithm;
  rules: Rule[];
}

export interface Subject {
  id: string;
  roles?: string[];
  department?: string;
  clearanceLevel?: number;
  tenantId?: string;
  attributes?: Record<string, any>;
  [key: string]: any;
}

export interface Resource {
  id: string;
  type: string;
  ownerId?: string;
  department?: string;
  classification?: string;
  tenantId?: string;
  attributes?: Record<string, any>;
  [key: string]: any;
}

export interface AccessEnvironment {
  currentTime?: string;
  dayOfWeek?: string;
  ipAddress?: string;
  isOfficeNetwork?: boolean;
  mfaVerified?: boolean;
  [key: string]: any;
}

export interface AccessRequest {
  subject: Subject;
  resource: Resource;
  action: string;
  environment?: AccessEnvironment;
}

export interface RuleEvaluationDetail {
  ruleId: string;
  ruleName?: string;
  effect: Effect;
  conditionMet: boolean;
  reason: string;
}

export interface PolicyEvaluationDetail {
  policyId: string;
  policyName: string;
  applicable: boolean;
  effect: Effect;
  matchedRules: RuleEvaluationDetail[];
  reason: string;
}

export interface DecisionResult {
  decision: Effect;
  reason: string;
  evaluatedPolicies: PolicyEvaluationDetail[];
  evaluationTimeMs: number;
}
