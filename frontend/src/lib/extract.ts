import type { IncidentCategory } from "@/data/types";

const DEV_DIGITS = "०१२३४५६७८९";
const normDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
const WORD_NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, छह: 6, सात: 7, आठ: 8, नौ: 9, दस: 10 };

export interface ExtractedReport {
  category: IncidentCategory;
  peopleAffected: number | null;
  peopleTrapped: number | null;
  injuries: boolean | null;
  vulnerable: string[];
  missing: string[];
}

/** Transparent keyword-based extraction used by the demonstration assistant (not ML inference). */
export function extractReport(text: string): ExtractedReport {
  const t = normDigits(text.toLowerCase());
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  let people: number | null = null;
  const m = t.match(/(\d{1,4})\s*(people|persons|log|लोग|व्यक्ति|members|family|residents)/);
  if (m) people = +m[1];
  else for (const [w, n] of Object.entries(WORD_NUM)) if (new RegExp(`(^|\\s)${w}\\s+(people|log|लोग|व्यक्ति)`).test(t)) people = n;
  const trappedFlag = has("trapped", "stuck", "stranded", "roof", "फंस", "फँस", "छत");
  const injuries = has("injur", "bleeding", "घायल", "चोट") ? true : has("no one injured", "कोई घायल नहीं") ? false : null;
  const vulnerable = [
    has("elderly", "old", "बुज़ुर्ग", "बुजुर्ग") && "elderly",
    has("pregnant", "गर्भवती") && "pregnant woman",
    has("child", "baby", "बच्च", "शिशु") && "children",
    has("disab", "wheelchair", "दिव्यांग") && "person with disability",
  ].filter(Boolean) as string[];
  const category: IncidentCategory = trappedFlag
    ? "PEOPLE_TRAPPED"
    : has("medical", "doctor", "ambulance", "pregnant", "डॉक्टर", "बीमार", "गर्भवती")
      ? "MEDICAL_EMERGENCY"
      : has("evacuat", "निकाल")
        ? "EVACUATION_NEEDED"
        : has("food", "water shortage", "drinking", "खाना", "पीने")
          ? "SUPPLY_SHORTAGE"
          : has("wire", "pole", "bridge", "collapsed", "बिजली")
            ? "INFRASTRUCTURE_DAMAGE"
            : has("house", "home", "घर", "पानी भर", "flood")
              ? "RESIDENTIAL_FLOODING"
              : "WATERLOGGING";
  const missing = [people === null && "number of people", injuries === null && "injuries", "exact location"].filter(Boolean) as string[];
  return { category, peopleAffected: people, peopleTrapped: trappedFlag ? people : null, injuries, vulnerable, missing };
}
