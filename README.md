# @raineworks/abac

> Scalable, high-performance Attribute-Based Access Control (ABAC) engine for TypeScript and JavaScript applications.

`@raineworks/abac` provides fine-grained, context-aware authorization. Instead of relying solely on static roles (RBAC), `@raineworks/abac` evaluates access decisions dynamically based on attributes of the **Subject**, **Resource**, **Action**, and **Environment**.

---

## Key Features

- **⚡ Sub-Millisecond Evaluation**: Optimized `PolicyStore` index structure filters candidate policies by `resourceType` and `action`, benchmarked at **10,000 evaluations across 1,000 policies in under 250ms**.
- **📜 Declarative YAML & Programmatic Policies**: Define authorization policies in clean `.yaml`/`.yml` files or construct them dynamically in TypeScript/JavaScript.
- **🔗 Dynamic Attribute Comparison**: Compare subject properties directly against resource attributes (e.g., `subject.id == resource.ownerId`, `subject.department == resource.department`, `subject.clearanceLevel >= resource.classificationLevel`).
- **🛡️ Powerful Combining Algorithms**: Built-in support for `deny-overrides` (default), `allow-overrides`, and `first-applicable` algorithms.
- **🧩 Rich Condition Operators**:
  - **Atomic Operators**: `equals`, `notEquals`, `greaterThan`, `greaterThanOrEqual`, `lessThan`, `lessThanOrEqual`, `in`, `notIn`, `contains`, `containsAny`, `containsAll`, `startsWith`, `endsWith`, `regex`, `equalsAttribute`, `inAttribute`, `containsAttribute`.
  - **Compound Operators**: Nest logical rules seamlessly with `allOf` (AND), `anyOf` (OR), and `noneOf` (NOT).
- **🔍 Audit-Ready Decision Traces**: Every evaluation returns detailed timing metadata (`evaluationTimeMs`), matched rules, and explicit evaluation reasons for audit logging and debugging.
- **🏷️ Native Import Aliases**: Configured with clean TypeScript path aliases (`@/`, `@engine/`, `@abac-types/`, `@presets/`).

---

## Installation

```bash
# Using npm
npm install @raineworks/abac

# Using bun
bun add @raineworks/abac

# Using pnpm
pnpm add @raineworks/abac
```

---

## Quick Start

### 1. Programmatic Usage

```typescript
import { AbacEngine, PolicyStore, Policy } from "@raineworks/abac";

// 1. Define an access policy
const documentPolicy: Policy = {
  id: "document-access-policy",
  name: "Document Security Policy",
  priority: 100,
  target: {
    resourceType: "document",
    action: ["read", "write"]
  },
  combiningAlgorithm: "deny-overrides",
  rules: [
    {
      id: "deny-external-top-secret",
      name: "Block Top Secret Outside Office Network",
      effect: "DENY",
      condition: {
        allOf: [
          { attribute: "resource.classification", operator: "equals", value: "TOP_SECRET" },
          { attribute: "environment.isOfficeNetwork", operator: "equals", value: false }
        ]
      }
    },
    {
      id: "allow-document-owner",
      name: "Document Owner Access",
      effect: "ALLOW",
      condition: {
        attribute: "subject.id",
        operator: "equalsAttribute",
        targetAttribute: "resource.ownerId"
      }
    }
  ]
};

// 2. Load policies into PolicyStore and initialize engine
const store = new PolicyStore();
store.addPolicy(documentPolicy);

const engine = new AbacEngine(store);

// 3. Evaluate an Access Request
const decision = engine.evaluate({
  subject: {
    id: "user-123",
    department: "Engineering"
  },
  resource: {
    id: "doc-99",
    type: "document",
    ownerId: "user-123",
    classification: "TOP_SECRET"
  },
  action: "read",
  environment: {
    isOfficeNetwork: true
  }
});

console.log(decision);
/*
Output:
{
  decision: "ALLOW",
  reason: "Allowed by policy 'Document Security Policy' (document-access-policy)...",
  evaluationTimeMs: 0.12,
  evaluatedPolicies: [...]
}
*/
```

---

### 2. Loading Policies from YAML Files

Create YAML policy files in a directory (e.g. `./policies/document-access.yaml`):

```yaml
id: document-access-policy
name: Enterprise Document Access Policy
description: Enforces document access control rules.
priority: 100
combiningAlgorithm: deny-overrides

target:
  resourceType: document
  action:
    - read
    - write

rules:
  - id: deny-untrusted-network-top-secret
    name: Block Top Secret outside Office Network
    effect: DENY
    condition:
      allOf:
        - attribute: resource.classification
          operator: equals
          value: TOP_SECRET
        - attribute: environment.isOfficeNetwork
          operator: equals
          value: false

  - id: allow-clearance-department-match
    name: Department Clearance Match
    effect: ALLOW
    condition:
      allOf:
        - attribute: subject.department
          operator: equalsAttribute
          targetAttribute: resource.department
        - attribute: subject.clearanceLevel
          operator: greaterThanOrEqual
          targetAttribute: resource.classificationLevel
```

Load all YAML policies automatically using `PolicyLoader`:

```typescript
import { AbacEngine, PolicyLoader, PolicyStore } from "@raineworks/abac";

// Load all .yaml and .yml files from a folder
const policies = await PolicyLoader.loadDirectory("policies");

const store = new PolicyStore();
store.loadPolicies(policies);

const engine = new AbacEngine(store);

const result = engine.evaluate({
  subject: { id: "alice", department: "Engineering", clearanceLevel: 4 },
  resource: { id: "doc-1", type: "document", department: "Engineering", classificationLevel: 3 },
  action: "read"
});

console.log(result.decision); // "ALLOW"
```

---

## Core Concepts & Architecture

### Access Request Context

An `AccessRequest` consists of four main attribute containers:

- **`subject`**: The requesting entity (User, Service, Client). Attributes include `id`, `roles`, `department`, `clearanceLevel`, `tenantId`, custom attributes, etc.
- **`resource`**: The target entity being accessed (Document, Financial Report, Patient Record). Attributes include `id`, `type`, `ownerId`, `department`, `classification`, `tenantId`, custom attributes, etc.
- **`action`**: The operation being attempted (`"read"`, `"write"`, `"delete"`, `"export"`, `"audit"`).
- **`environment`**: Contextual environment metadata (`isOfficeNetwork`, `mfaVerified`, `currentTime`, `dayOfWeek`, `ipAddress`, `isEmergencyMode`).

```typescript
export interface AccessRequest {
  subject: Subject;
  resource: Resource;
  action: string;
  environment?: AccessEnvironment;
}
```

---

## Policy Combining Algorithms

When multiple policies or rules apply to a request, the `combiningAlgorithm` dictates how conflicting decisions are reconciled:

| Algorithm | Description | Default Fallback |
| :--- | :--- | :--- |
| **`deny-overrides`** *(Default)* | If **any** applicable rule/policy returns `DENY`, the decision is `DENY`. `ALLOW` is granted only if at least one rule matches `ALLOW` and no rules return `DENY`. | `DENY` |
| **`allow-overrides`** | If **any** applicable rule/policy returns `ALLOW`, the decision is `ALLOW`, even if other rules evaluate to `DENY`. | `DENY` |
| **`first-applicable`** | Evaluates policies in order of priority (highest first) and returns the decision of the first policy with matching rule conditions. | `DENY` |

---

## Condition Operators Reference

### 1. Atomic Operators (Fixed Values)

| Operator | Left Value (`attribute`) | Right Value (`value`) | Example |
| :--- | :--- | :--- | :--- |
| `equals` | Any primitive | Any primitive | `subject.department == "Finance"` |
| `notEquals` | Any primitive | Any primitive | `subject.tenantId != "competitor"` |
| `greaterThan` | Number / Date ISO | Number / Date ISO | `subject.clearanceLevel > 2` |
| `greaterThanOrEqual` | Number / Date ISO | Number / Date ISO | `subject.clearanceLevel >= 3` |
| `lessThan` | Number / Date ISO | Number / Date ISO | `resource.riskScore < 50` |
| `lessThanOrEqual` | Number / Date ISO | Number / Date ISO | `resource.riskScore <= 100` |
| `in` | Value | Array / String | `subject.department in ["HR", "Legal"]` |
| `notIn` | Value | Array | `subject.role notIn ["GUEST", "BLOCKED"]` |
| `contains` | Array / String | Value | `subject.roles contains "ADMIN"` |
| `containsAny` | Array | Array | `subject.roles containsAny ["CFO", "AUDITOR"]` |
| `containsAll` | Array | Array | `subject.roles containsAll ["MANAGER", "AUDITOR"]` |
| `startsWith` | String | String | `resource.id startsWith "doc-eng-"` |
| `endsWith` | String | String | `resource.filename endsWith ".pdf"` |
| `regex` | String | Regex pattern string | `subject.department matches "^Fin.*"` |

### 2. Dynamic Attribute Operators

Dynamic attribute operators compare a field on the `subject` or `environment` directly to a target property on the `resource` via `targetAttribute`:

| Operator | Attribute | Target Attribute | Description |
| :--- | :--- | :--- | :--- |
| `equalsAttribute` | `subject.id` | `resource.ownerId` | `subject.id == resource.ownerId` |
| `inAttribute` | `subject.department` | `resource.allowedDepartments` | Subject department exists in resource allowed departments list |
| `containsAttribute` | `resource.tags` | `subject.assignedTag` | Resource tags array contains subject assigned tag |

### 3. Compound Operators

Nest conditions logically using `allOf`, `anyOf`, and `noneOf`:

```yaml
condition:
  allOf: # AND
    - attribute: subject.department
      operator: equals
      value: Engineering
    - anyOf: # OR
        - attribute: subject.id
          operator: equalsAttribute
          targetAttribute: resource.ownerId
        - attribute: subject.clearanceLevel
          operator: greaterThanOrEqual
          value: 4
    - noneOf: # NOT
        - attribute: environment.isOfficeNetwork
          operator: equals
          value: false
```

---

## API Documentation

### `AbacEngine`

Main decision evaluation engine.

```typescript
class AbacEngine {
  constructor(policyStore?: PolicyStore, defaultAlgorithm?: CombiningAlgorithm);
  
  public evaluate(request: AccessRequest): DecisionResult;
  public getStore(): PolicyStore;
}
```

#### `DecisionResult` Interface

```typescript
export interface DecisionResult {
  decision: "ALLOW" | "DENY";
  reason: string;
  evaluatedPolicies: PolicyEvaluationDetail[];
  evaluationTimeMs: number;
}
```

---

### `PolicyStore`

High-performance in-memory policy registry with fast index lookup.

```typescript
class PolicyStore {
  public addPolicy(policy: Policy): void;
  public loadPolicies(policies: Policy[]): void;
  public getCandidatePolicies(resourceType: string, action: string): Policy[];
  public getAllPolicies(): Policy[];
  public getPolicy(id: string): Policy | undefined;
  public clear(): void;
}
```

---

### `PolicyLoader`

Static utility for loading and validating YAML policy files.

```typescript
class PolicyLoader {
  public static parseYamlString(yamlContent: string): Policy;
  public static loadFile(filePath: string): Promise<Policy>;
  public static loadDirectory(dirPath: string): Promise<Policy[]>;
}
```

---

### `ConditionEvaluator`

Low-level condition evaluator and nested path resolver.

```typescript
class ConditionEvaluator {
  public evaluate(condition: Condition, context: AccessRequest): { met: boolean; reason: string };
}

// Safely extracts nested property paths (e.g. "subject.attributes.clearance")
function getAttributeValue(obj: Record<string, any>, path: string): any;
```

---

## TypeScript Path Aliases

This repository is configured with TypeScript path aliases for clean imports:

```json
// tsconfig.json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@engine/*": ["src/engine/*"],
      "@abac-types/*": ["src/types/*"],
      "@presets/*": ["src/presets/*"]
    }
  }
}
```

You can import internal modules using path aliases:

```typescript
import { AbacEngine } from "@/engine/abac-engine";
import { PolicyStore } from "@/engine/policy-store";
import type { AccessRequest } from "@/types/abac";
```

---

## Development & Testing

```bash
# Run test suite (using Bun)
bun test

# Build TypeScript output to dist/
bun run build

# Run Biome linter
bun run lint

# Auto-fix linting issues
bun run lint:fix

# Format codebase
bun run format
```

---

## Benchmark Results

Evaluation benchmark results running 10,000 requests across 1,000 indexed policies:

```text
bun test v1.3.14
(pass) Scalability & Performance Benchmark > should evaluate 10,000 requests across 1,000 policies in sub-500ms [210ms]
```

Average per-request latency: **~0.021 ms** (21 microseconds).

---

## License

[MIT](LICENSE) © Raineworks
