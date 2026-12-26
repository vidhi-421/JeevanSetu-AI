import type { Messages } from "./en";

const hi: Messages = {
  nav: {
    overview: "अवलोकन", map: "लाइव इंटेलिजेंस मानचित्र", incidents: "आपातकालीन घटनाएँ", teams: "बचाव दल",
    resources: "संसाधन प्रबंधन", calling: "AI कॉलिंग एजेंट", fusion: "घटना संलयन", analytics: "विश्लेषण",
    responsible: "ज़िम्मेदार AI", settings: "सेटिंग्स", assistant: "AI सहायक", voice: "वॉइस सहायक",
    imageAnalysis: "छवि विश्लेषण", dashboard: "डैशबोर्ड", report: "आपातकाल रिपोर्ट करें", myReports: "मेरी रिपोर्ट",
    shelters: "राहत शिविर", safety: "सुरक्षा दिशानिर्देश", drafts: "ऑफ़लाइन ड्राफ़्ट", profile: "प्रोफ़ाइल व सेटिंग्स",
    missions: "सौंपे गए मिशन", requests: "संसाधन अनुरोध", history: "मिशन इतिहास",
  },
  common: {
    search: "घटनाएँ, स्थान या बचाव दल खोजें…", demoMode: "डेमो मोड • सिम्युलेटेड आपातकालीन डेटा",
    viewAll: "सभी देखें", review: "समीक्षा", dispatch: "दल भेजें", save: "सहेजें", cancel: "रद्द करें", close: "बंद करें",
    submit: "जमा करें", back: "वापस", next: "आगे", reset: "रीसेट", edit: "संपादित करें", details: "विवरण", retry: "पुनः प्रयास",
    online: "ऑनलाइन", offline: "ऑफ़लाइन", loading: "लोड हो रहा है…", noResults: "कोई परिणाम नहीं मिला", signOut: "साइन आउट",
    notifications: "सूचनाएँ", markAllRead: "सभी को पढ़ा हुआ चिह्नित करें", help: "सहायता", language: "भाषा",
    notEmergencyService: "JeevanSetu AI आधिकारिक आपातकालीन सेवाओं का विकल्प नहीं है। तत्काल खतरे में 112 पर कॉल करें।",
  },
  dashboard: {
    title: "बचाव कमांड सेंटर",
    subtitle: "आपात स्थितियों की निगरानी करें, बचाव कार्यों का समन्वय करें और महत्वपूर्ण संसाधनों का प्रबंधन करें।",
    generateReport: "रिपोर्ट बनाएँ", createIncident: "घटना दर्ज करें", activeIncidents: "सक्रिय घटनाएँ",
    critical: "गंभीर आपात स्थितियाँ", availableTeams: "उपलब्ध बचाव दल", rescued: "बचाए गए लोग",
    map: "इंटरैक्टिव बाढ़ इंटेलिजेंस मानचित्र", priority: "प्राथमिक घटनाएँ", dispatchTable: "बचाव अभियान प्रेषण तालिका",
    logistics: "संसाधन उपलब्धता व लॉजिस्टिक्स",
  },
  report: {
    title: "बाढ़ आपातकाल की रिपोर्ट करें", describe: "बताइए क्या हो रहा है", location: "स्थान", useGps: "मेरा स्थान उपयोग करें",
    category: "आपातकाल का प्रकार", affected: "प्रभावित लोग", trapped: "फंसे हुए लोग", injuries: "क्या कोई घायल है?",
    vulnerable: "संवेदनशील लोग मौजूद", photo: "फ़ोटो जोड़ें", voice: "आवाज़ रिकॉर्ड करें", preview: "अपनी रिपोर्ट की समीक्षा करें",
    confirm: "मैं पुष्टि करता/करती हूँ कि यह जानकारी सही है", submitting: "JeevanSetu को भेजा जा रहा है…",
    savedOffline: "ऑफ़लाइन सहेजा गया", waiting: "कनेक्शन की प्रतीक्षा", syncing: "सिंक हो रहा है", submitted: "सफलतापूर्वक जमा",
    failed: "जमा नहीं हो सका", yes: "हाँ", no: "नहीं", unknown: "पता नहीं",
  },
  chat: {
    title: "JeevanSetu AI सहायक", placeholder: "अपना संदेश लिखें…", send: "भेजें", newChat: "नई बातचीत",
    clear: "बातचीत साफ़ करें", toVoice: "वॉइस सहायक पर जाएँ", toText: "टेक्स्ट पर जाएँ", human: "मानव सहायता का अनुरोध",
    shareLocation: "स्थान साझा करें", attach: "छवि संलग्न करें", demoLabel: "प्रदर्शन सहायक — निर्धारित उत्तर, लाइव AI नहीं",
    suggestions: "सुझाए गए प्रश्न", prepareReport: "आपातकालीन रिपोर्ट तैयार करें",
  },
  voice: {
    title: "JeevanSetu वॉइस सहायक", greeting: "नमस्ते! मैं आपकी कैसे मदद कर सकता हूँ?", talk: "JeevanSetu AI से बात करें",
    idle: "तैयार", listening: "सुन रहा हूँ…", processing: "प्रोसेस हो रहा है…", speaking: "बोल रहा हूँ…", paused: "रुका हुआ",
    muted: "माइक्रोफ़ोन बंद", error: "कुछ गलत हो गया", offlineState: "ऑफ़लाइन — टेक्स्ट रिपोर्ट का उपयोग करें",
    mute: "म्यूट", unmute: "अनम्यूट", stop: "रोकें", replay: "दोबारा सुनें", end: "बातचीत समाप्त करें", typeInstead: "लिखकर बताएँ",
  },
  public: {
    heroTitle: "जीवन जोड़ें। बचाव का समन्वय करें।",
    heroSubtitle: "मानव-केंद्रित बाढ़ इंटेलिजेंस और ज़िम्मेदार आपातकालीन समन्वय, AI द्वारा संचालित।",
    explore: "प्लेटफ़ॉर्म देखें", signIn: "साइन इन", signUp: "साइन अप",
  },
};
export default hi;
