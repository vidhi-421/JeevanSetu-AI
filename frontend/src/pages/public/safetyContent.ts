/** Offline fallback mirroring the backend safety knowledge base (services/assistant.py SAFETY_KB). */
export const SAFETY_FALLBACK = [
  { id: "kb-1", topic: "trapped", title: "If you are trapped by rising water", content: "Move to the highest floor or roof. Do not enter flowing water. Signal with a bright cloth or torch. Call 112 (national emergency) and keep your phone charged." },
  { id: "kb-2", topic: "evacuation", title: "Before evacuating", content: "Switch off electricity and gas at the mains. Carry ID, medicines, drinking water and a charged phone. Follow routes announced by local authorities." },
  { id: "kb-3", topic: "water", title: "Drinking water safety", content: "Drink only boiled, chlorinated or sealed bottled water. Floodwater is contaminated." },
  { id: "kb-4", topic: "electric", title: "Electrical hazards", content: "Stay away from fallen power lines and submerged electrical equipment." },
  { id: "kb-5", topic: "contacts", title: "Emergency numbers (India)", content: "112 National Emergency · 1078 NDMA Disaster Helpline · 108 Ambulance · 101 Fire." },
];
