export type Project = { id: string; title: string; date: string; doi: string; details: string };

export const zenodoSoftware: Project[] = [
  { id: "aipico", title: "AIPICO — Clinical Question App", date: "Aug 2026", doi: "10.5281/zenodo.22170007", details: "AI tool that helps clinicians and researchers turn a clinical problem into a structured PICO question (Population, Intervention, Comparison, Outcome) to guide evidence searches. Part of the AIMed Suite." },
  { id: "aipico-app", title: "AIPICO App", date: "Oct 2026", doi: "10.5281/zenodo.23346957", details: "Later application release of AIPICO for building structured PICO clinical questions to support literature searching and evidence-based practice." },
  { id: "aimed", title: "AIMED", date: "Oct 2026", doi: "10.5281/zenodo.23346934", details: "The AIMed Suite portal connecting tools for evidence discovery, critical appraisal, systematic reviews, scientific writing and clinical decision support (tools include AIPICO, AppraisAI, Preppt, SciDraft AI, SysrevAI, AIVF). Live at roshdy-med-suite.vercel.app." },
  { id: "aifv", title: "AIFV v2.1", date: "Oct 2026", doi: "10.5281/zenodo.23346889", details: "AI-supported tool in the IVF / fertility area (AIVF in the AIMed Suite), version 2.1, intended to support reproductive-medicine research and clinical work." },
  { id: "limitless", title: "Limitless AI Clinical Assistant", date: "Sep 2026", doi: "10.5281/zenodo.22774420", details: "An AI clinical assistant designed to support clinicians with medical information and decision support; it complements, not replaces, professional judgment." },
  { id: "ams-eg", title: "AMS Egypt", date: "Sep 2026", doi: "10.5281/zenodo.22898480", details: "Project focused on Egypt's healthcare context (AMS Egypt), archived as open-source code." },
  { id: "ehc-obgyn", title: "EHC Obstetric & Gynecology Guidelines Search", date: "Sep 2026", doi: "10.5281/zenodo.22898505", details: "Search tool for obstetrics and gynecology clinical guidelines, helping clinicians find relevant guideline recommendations quickly." },
  { id: "free-ai-tracker", title: "Free AI Tracker", date: "Sep 2026", doi: "10.5281/zenodo.22898411", details: "Tracker of free AI tools and resources, archived as open-source code." },
  { id: "rorogpt", title: "RoroGPT", date: "Oct 2026", doi: "10.5281/zenodo.23346975", details: "A custom GPT-style AI assistant project by Dr. Raouf Roshdy, archived as open-source code." },
];
