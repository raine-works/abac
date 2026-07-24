import type { Policy } from "@/types/abac";

export class PolicyStore {
  private policies: Map<string, Policy> = new Map();

  // Index maps for scaling evaluation lookup performance
  private resourceTypeIndex: Map<string, Set<string>> = new Map();
  private wildcardResourcePolicies: Set<string> = new Set();

  /**
   * Adds or updates a policy in the store, automatically updating indexes.
   */
  public addPolicy(policy: Policy): void {
    this.policies.set(policy.id, policy);
    this.indexPolicy(policy);
  }

  /**
   * Loads multiple policies at once.
   */
  public loadPolicies(policies: Policy[]): void {
    for (const policy of policies) {
      this.addPolicy(policy);
    }
  }

  /**
   * Clears all loaded policies and reset indexes.
   */
  public clear(): void {
    this.policies.clear();
    this.resourceTypeIndex.clear();
    this.wildcardResourcePolicies.clear();
  }

  /**
   * Retrieves all policies currently in the store.
   */
  public getAllPolicies(): Policy[] {
    return Array.from(this.policies.values()).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }

  public getPolicy(id: string): Policy | undefined {
    return this.policies.get(id);
  }

  /**
   * Efficiently finds candidate policies for a given resource type and action.
   * Returns policies sorted by priority (highest priority first).
   */
  public getCandidatePolicies(resourceType: string, action: string): Policy[] {
    const candidateIds = new Set<string>();

    // Add wildcard resource policies
    for (const id of this.wildcardResourcePolicies) {
      candidateIds.add(id);
    }

    // Add policies indexed for this specific resource type
    const indexed = this.resourceTypeIndex.get(resourceType.toLowerCase());
    if (indexed) {
      for (const id of indexed) {
        candidateIds.add(id);
      }
    }

    // Filter candidate policies to ensure action match if policy specifies actions
    const candidates: Policy[] = [];
    for (const id of candidateIds) {
      const policy = this.policies.get(id);
      if (!policy) continue;

      if (this.matchesTarget(policy, resourceType, action)) {
        candidates.push(policy);
      }
    }

    // Sort by priority descending
    return candidates.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }

  private matchesTarget(policy: Policy, resourceType: string, action: string): boolean {
    if (!policy.target) return true;

    // Check resourceType match
    if (policy.target.resourceType) {
      const resTypes = Array.isArray(policy.target.resourceType)
        ? policy.target.resourceType
        : [policy.target.resourceType];

      const resMatch = resTypes.some(
        (rt) => rt === "*" || rt.toLowerCase() === resourceType.toLowerCase(),
      );
      if (!resMatch) return false;
    }

    // Check action match
    if (policy.target.action) {
      const actions = Array.isArray(policy.target.action)
        ? policy.target.action
        : [policy.target.action];

      const actMatch = actions.some(
        (act) => act === "*" || act.toLowerCase() === action.toLowerCase(),
      );
      if (!actMatch) return false;
    }

    return true;
  }

  private indexPolicy(policy: Policy): void {
    if (!policy.target?.resourceType) {
      this.wildcardResourcePolicies.add(policy.id);
      return;
    }

    const resTypes = Array.isArray(policy.target.resourceType)
      ? policy.target.resourceType
      : [policy.target.resourceType];

    for (const rt of resTypes) {
      if (rt === "*") {
        this.wildcardResourcePolicies.add(policy.id);
      } else {
        const key = rt.toLowerCase();
        let set = this.resourceTypeIndex.get(key);
        if (!set) {
          set = new Set();
          this.resourceTypeIndex.set(key, set);
        }
        set.add(policy.id);
      }
    }
  }
}
