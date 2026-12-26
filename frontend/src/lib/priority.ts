import type { IncidentCategory, PriorityFactor, Severity } from "@/data/types";

const CATEGORY_POINTS: Record<IncidentCategory, number> = {
  PEOPLE_TRAPPED: 35,
  MEDICAL_EMERGENCY: 30,
  EVACUATION_NEEDED: 25,
  RESIDENTIAL_FLOODING: 15,
  INFRASTRUCTURE_DAMAGE: 12,
  SUPPLY_SHORTAGE: 10,
  WATERLOGGING: 5,
};

export interface PriorityInput {
  category: IncidentCategory;
  peopleAffected: number | null;
  peopleTrapped: number | null;
  injuries: boolean | null;
  vulnerable: string[];
}

/** Mirrors backend services/priority.py — explainable, rule-based decision support. */
export function scorePriority(input: PriorityInput) {
  const factors: PriorityFactor[] = [
    { key: "category", label: `Category: ${input.category.replace(/_/g, " ").toLowerCase()}`, points: CATEGORY_POINTS[input.category] },
  ];
  if (input.peopleTrapped) factors.push({ key: "trapped", label: `${input.peopleTrapped} people trapped`, points: Math.min(30, 10 + input.peopleTrapped * 3) });
  if (input.injuries) factors.push({ key: "injury", label: "Injuries reported", points: 12 });
  if (input.vulnerable.length)
    factors.push({ key: "vulnerability", label: `Vulnerable: ${input.vulnerable.join(", ")}`, points: Math.min(12, input.vulnerable.length * 4) });
  if (input.peopleAffected) factors.push({ key: "scale", label: `${input.peopleAffected} people affected`, points: Math.min(10, Math.floor(input.peopleAffected / 5) + 2) });
  const unknown = [input.peopleTrapped, input.injuries, input.peopleAffected].filter((v) => v === null).length;
  const score = Math.min(100, factors.reduce((s, f) => s + f.points, 0));
  const severity: Severity = score >= 75 ? "CRITICAL" : score >= 50 ? "HIGH" : score >= 25 ? "MEDIUM" : "LOW";
  return { score, severity, factors, uncertainty: Math.min(0.9, 0.12 + unknown * 0.18) };
}
