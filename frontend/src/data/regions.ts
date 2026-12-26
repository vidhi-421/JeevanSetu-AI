import type { Region } from "./types";

export const REGIONS: Region[] = [
  { id: "delhi", city: "New Delhi", state: "Delhi", center: [28.6139, 77.209], zoom: 12, hasDemoData: true },
  { id: "vadodara", city: "Vadodara", state: "Gujarat", center: [22.3072, 73.1812], zoom: 13, hasDemoData: true },
  { id: "guwahati", city: "Guwahati", state: "Assam", center: [26.1445, 91.7362], zoom: 12, hasDemoData: false },
  { id: "patna", city: "Patna", state: "Bihar", center: [25.5941, 85.1376], zoom: 12, hasDemoData: false },
  { id: "kochi", city: "Kochi", state: "Kerala", center: [9.9312, 76.2673], zoom: 12, hasDemoData: false },
  { id: "mumbai", city: "Mumbai", state: "Maharashtra", center: [19.076, 72.8777], zoom: 11, hasDemoData: false },
  { id: "chennai", city: "Chennai", state: "Tamil Nadu", center: [13.0827, 80.2707], zoom: 12, hasDemoData: false },
  { id: "kolkata", city: "Kolkata", state: "West Bengal", center: [22.5726, 88.3639], zoom: 12, hasDemoData: false },
  { id: "bhubaneswar", city: "Bhubaneswar", state: "Odisha", center: [20.2961, 85.8245], zoom: 12, hasDemoData: false },
];

export const regionById = (id: string) => REGIONS.find((r) => r.id === id) ?? REGIONS[0];
export const DEFAULT_REGION = "delhi";
