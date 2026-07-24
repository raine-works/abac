import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import type { Policy } from "@/types/abac";

export class PolicyLoader {
  /**
   * Parses a single YAML string into a Policy object.
   */
  public static parseYamlString(yamlContent: string): Policy {
    const rawData = parse(yamlContent);
    return PolicyLoader.validateAndNormalize(rawData);
  }

  /**
   * Reads and parses a single YAML file from disk.
   */
  public static async loadFile(filePath: string): Promise<Policy> {
    const text = await readFile(filePath, "utf-8");
    return PolicyLoader.parseYamlString(text);
  }

  /**
   * Reads all .yaml and .yml files from a directory.
   */
  public static async loadDirectory(dirPath: string): Promise<Policy[]> {
    const policies: Policy[] = [];
    try {
      const files = await readdir(dirPath);
      for (const fileName of files) {
        if (fileName.endsWith(".yaml") || fileName.endsWith(".yml")) {
          const fullPath = join(dirPath, fileName);
          const policy = await PolicyLoader.loadFile(fullPath);
          policies.push(policy);
        }
      }
    } catch (err: any) {
      console.warn(`[PolicyLoader] Warning loading directory ${dirPath}: ${err?.message}`);
    }
    return policies;
  }

  private static validateAndNormalize(raw: any): Policy {
    if (!raw || typeof raw !== "object") {
      throw new Error("Invalid policy format: Expected YAML object");
    }
    if (!raw.id || typeof raw.id !== "string") {
      throw new Error("Invalid policy format: Missing required field 'id'");
    }
    if (!raw.name || typeof raw.name !== "string") {
      throw new Error("Invalid policy format: Missing required field 'name'");
    }
    if (!Array.isArray(raw.rules)) {
      throw new Error(`Invalid policy format in '${raw.id}': 'rules' must be an array`);
    }

    for (let i = 0; i < raw.rules.length; i++) {
      const rule = raw.rules[i];
      if (!rule.id) {
        rule.id = `rule-${i + 1}`;
      }
      if (rule.effect !== "ALLOW" && rule.effect !== "DENY") {
        throw new Error(
          `Invalid rule effect '${rule.effect}' in policy '${raw.id}'. Must be ALLOW or DENY.`,
        );
      }
      if (!rule.condition) {
        throw new Error(`Rule '${rule.id}' in policy '${raw.id}' is missing 'condition'.`);
      }
    }

    return raw as Policy;
  }
}
