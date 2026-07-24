import type { AccessRequest } from "@/types/abac";

export interface DemoPreset {
  id: string;
  title: string;
  description: string;
  category: "Document Security" | "Healthcare EHR" | "Multi-Tenant Finance";
  expectedResult: "ALLOW" | "DENY";
  request: AccessRequest;
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "preset-doc-owner",
    title: "Document Owner Access (Remote)",
    description: "User 'alice-123' accessing her own engineering document while working remotely.",
    category: "Document Security",
    expectedResult: "ALLOW",
    request: {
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
        classification: "CONFIDENTIAL",
        classificationLevel: 3,
      },
      action: "read",
      environment: {
        isOfficeNetwork: false,
        mfaVerified: true,
      },
    },
  },
  {
    id: "preset-top-secret-blocked",
    title: "Untrusted Network Top-Secret Block",
    description:
      "Engineer with Level 5 clearance attempting to read TOP_SECRET document from home without office network.",
    category: "Document Security",
    expectedResult: "DENY",
    request: {
      subject: {
        id: "user-top-sec",
        department: "Engineering",
        clearanceLevel: 5,
      },
      resource: {
        id: "doc-secret-9",
        type: "document",
        ownerId: "boss-007",
        department: "Engineering",
        classification: "TOP_SECRET",
        classificationLevel: 5,
      },
      action: "read",
      environment: {
        isOfficeNetwork: false,
        mfaVerified: true,
      },
    },
  },
  {
    id: "preset-er-override",
    title: "Emergency Room ER Override",
    description: "Paramedic viewing patient chart in emergency life-threat mode.",
    category: "Healthcare EHR",
    expectedResult: "ALLOW",
    request: {
      subject: {
        id: "paramedic-55",
        roles: ["PARAMEDIC"],
        tenantId: "st-jude-hospital",
      },
      resource: {
        id: "patient-chart-990",
        type: "patient_record",
        tenantId: "st-jude-hospital",
      },
      action: "read",
      environment: {
        isEmergencyMode: true,
      },
    },
  },
  {
    id: "preset-cross-tenant-blocked",
    title: "Cross-Hospital Tenant Data Leak Prevention",
    description: "Doctor from Hospital A attempting to read patient chart from Hospital B.",
    category: "Healthcare EHR",
    expectedResult: "DENY",
    request: {
      subject: {
        id: "dr-house",
        roles: ["DOCTOR"],
        tenantId: "hospital-alpha",
      },
      resource: {
        id: "patient-chart-300",
        type: "patient_record",
        assignedDoctorId: "dr-house",
        tenantId: "hospital-beta", // Different hospital tenant
      },
      action: "read",
    },
  },
  {
    id: "preset-cfo-finance-export",
    title: "CFO Approved Financial Export",
    description: "CFO exporting an approved multi-tenant financial audit report.",
    category: "Multi-Tenant Finance",
    expectedResult: "ALLOW",
    request: {
      subject: {
        id: "cfo-jane",
        roles: ["CFO", "EXECUTIVE"],
        tenantId: "acme-corp",
        department: "Executive",
      },
      resource: {
        id: "fin-q3-2026",
        type: "financial_report",
        tenantId: "acme-corp",
        status: "APPROVED",
      },
      action: "export",
    },
  },
];
