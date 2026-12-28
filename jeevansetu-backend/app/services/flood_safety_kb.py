"""Curated, verified general flood-safety knowledge base for grounded Q&A.

Sources represent general public flood-safety guidance (NDMA / disaster preparedness).
This knowledge base intentionally contains NO live evacuation routes, real-time flood
levels, or shelter availability data so the assistant never fabricates them.
"""

from typing import TypedDict


class KBEntry(TypedDict):
    id: str
    topic: str
    title: str
    keywords: list[str]
    content: str


FLOOD_SAFETY_KB: list[KBEntry] = [
    {
        "id": "kb-higher-ground",
        "topic": "immediate_safety",
        "title": "Move to Higher Ground Immediately",
        "keywords": ["water", "rising", "flood", "trapped", "house", "roof", "upstairs", "floor", "evacuate", "higher"],
        "content": (
            "If floodwater is entering your building or rising nearby, move to the highest safe floor "
            "or higher ground away from riverbanks, drains, and low-lying roads. Avoid entering attics "
            "with no exit route to the roof."
        ),
    },
    {
        "id": "kb-avoid-moving-water",
        "topic": "water_hazards",
        "title": "Never Walk, Swim, or Drive Through Floodwater",
        "keywords": ["walk", "drive", "car", "road", "swim", "current", "cross", "bridge", "street"],
        "content": (
            "Do not walk, swim, or drive through moving floodwater. Even shallow fast-moving water "
            "can knock down adults and stall or sweep away vehicles. Floodwater may conceal open manholes, "
            "damaged roads, sharp debris, or sewage."
        ),
    },
    {
        "id": "kb-electrical-safety",
        "topic": "electrical_hazards",
        "title": "Electrical and Gas Safety",
        "keywords": ["electric", "electricity", "power", "wire", "shock", "appliance", "switch", "gas", "cylinder"],
        "content": (
            "Turn off the main electricity supply and gas valve ONLY if it is safe to reach them while "
            "standing on a dry surface. Do not touch electrical appliances or switches if you are wet or "
            "standing in water. Stay well away from fallen power lines and report them to authorities."
        ),
    },
    {
        "id": "kb-drinking-water-health",
        "topic": "health_hygiene",
        "title": "Safe Drinking Water and Hygiene",
        "keywords": ["drink", "drinking", "water", "boil", "food", "sick", "injury", "wound", "medicine", "hygiene", "contaminated"],
        "content": (
            "Do not drink untreated floodwater or use it to wash food or brush teeth. Use bottled, "
            "sealed, or boiled water for drinking if safe heating is available. Discard food that came "
            "into contact with floodwater. Clean and cover cuts to reduce infection risk, and seek "
            "medical help for serious injuries or fever."
        ),
    },
    {
        "id": "kb-emergency-kit",
        "topic": "preparedness",
        "title": "Essential Emergency Items",
        "keywords": ["kit", "bag", "pack", "bring", "torch", "flashlight", "phone", "battery", "document", "medicine"],
        "content": (
            "If you have time to grab essentials safely, carry drinking water, dry food, essential "
            "medicines, a flashlight/torch with spare batteries, a charged phone/power bank, basic "
            "first-aid supplies, and waterproof-wrapped identity/medical documents."
        ),
    },
    {
        "id": "kb-signaling-rescue",
        "topic": "rescue_signaling",
        "title": "Waiting and Signaling for Rescue",
        "keywords": ["help", "rescue", "signal", "stuck", "stranded", "battery", "call", "112", "ndrf", "emergency"],
        "content": (
            "Conserve phone battery by lowering screen brightness and closing unused apps. Call official "
            "emergency services (such as 112 in India) or state/district disaster helplines. "
            "If stranded, share your landmarks and number of people requiring help, and signal rescuers "
            "from a safe, visible spot using bright cloth, whistle, or flashlight."
        ),
    },
    {
        "id": "kb-vulnerable-groups",
        "topic": "vulnerable_groups",
        "title": "Supporting Children, Elderly, and Persons with Disabilities",
        "keywords": ["elderly", "old", "child", "children", "baby", "infant", "pregnant", "disabled", "wheelchair"],
        "content": (
            "Keep children, elderly family members, pregnant individuals, and persons with disabilities "
            "close together in a dry, elevated location. When reporting an emergency, clearly state "
            "medical conditions, mobility needs, and required medicines so coordinators can prioritize review."
        ),
    },
]
