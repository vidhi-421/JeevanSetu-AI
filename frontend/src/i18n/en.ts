const en = {
  nav: {
    overview: "Overview", map: "Live Intelligence Map", incidents: "Emergency Incidents", teams: "Rescue Teams",
    resources: "Resource Management", calling: "AI Calling Agent", fusion: "Incident Fusion", analytics: "Analytics",
    responsible: "Responsible AI", settings: "Settings", assistant: "AI Assistant", voice: "Voice Assistant",
    imageAnalysis: "Image Analysis", dashboard: "Dashboard", report: "Report Emergency", myReports: "My Reports",
    shelters: "Relief Shelters", safety: "Safety Guidelines", drafts: "Offline Drafts", profile: "Profile & Settings",
    missions: "Assigned Missions", requests: "Resource Requests", history: "Mission History",
  },
  common: {
    search: "Search incidents, locations, or rescue teams…", demoMode: "DEMO MODE • Simulated Emergency Data",
    viewAll: "View all", review: "Review", dispatch: "Dispatch Team", save: "Save", cancel: "Cancel", close: "Close",
    submit: "Submit", back: "Back", next: "Next", reset: "Reset", edit: "Edit", details: "Details", retry: "Retry",
    online: "Online", offline: "Offline", loading: "Loading…", noResults: "No results found", signOut: "Sign out",
    notifications: "Notifications", markAllRead: "Mark all as read", help: "Help", language: "Language",
    notEmergencyService: "JeevanSetu AI does not replace official emergency services. In immediate danger, call 112.",
  },
  dashboard: {
    title: "Rescue Command Center",
    subtitle: "Monitor emergencies, coordinate rescue operations and manage critical resources.",
    generateReport: "Generate Report", createIncident: "Create Incident", activeIncidents: "Active Incidents",
    critical: "Critical Emergencies", availableTeams: "Available Rescue Teams", rescued: "People Rescued",
    map: "Interactive Flood Intelligence Map", priority: "Priority Incidents", dispatchTable: "Rescue Operations Dispatch Table",
    logistics: "Resource Availability & Logistics",
  },
  report: {
    title: "Report a flood emergency", describe: "Describe what is happening", location: "Location", useGps: "Use my location",
    category: "Type of emergency", affected: "People affected", trapped: "People trapped", injuries: "Anyone injured?",
    vulnerable: "Vulnerable people present", photo: "Add a photo", voice: "Record voice", preview: "Review your report",
    confirm: "I confirm this information is accurate", submitting: "Sending to JeevanSetu…",
    savedOffline: "Saved offline", waiting: "Waiting for connection", syncing: "Synchronizing", submitted: "Submitted successfully",
    failed: "Submission failed", yes: "Yes", no: "No", unknown: "Not sure",
  },
  chat: {
    title: "JeevanSetu AI Assistant", placeholder: "Type your message…", send: "Send", newChat: "New conversation",
    clear: "Clear conversation", toVoice: "Switch to Voice Assistant", toText: "Switch to Text", human: "Request human assistance",
    shareLocation: "Share location", attach: "Attach image", demoLabel: "Demonstration assistant — deterministic responses, not live AI",
    suggestions: "Suggested questions", prepareReport: "Prepare emergency report",
  },
  voice: {
    title: "JeevanSetu Voice Assistant", greeting: "Hello! How can I help you?", talk: "Talk to JeevanSetu AI",
    idle: "Ready", listening: "Listening…", processing: "Processing…", speaking: "Speaking…", paused: "Paused",
    muted: "Microphone muted", error: "Something went wrong", offlineState: "Offline — use text reporting",
    mute: "Mute", unmute: "Unmute", stop: "Stop", replay: "Replay", end: "End conversation", typeInstead: "Type instead",
  },
  public: {
    heroTitle: "Connecting Lives. Coordinating Rescue.",
    heroSubtitle: "Human-centric flood intelligence and responsible emergency coordination, powered by AI.",
    explore: "Explore Platform", signIn: "Sign In", signUp: "Sign Up",
  },
};
export default en;
export type Messages = typeof en;
