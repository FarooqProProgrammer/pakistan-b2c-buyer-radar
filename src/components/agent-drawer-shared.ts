export const JOB_CARDS = [
  {
    title: "Today's priorities",
    prompt: "What needs me today?",
    description: "Leads, drafts, and scans that need action",
    icon: "sparkles" as const,
  },
  {
    title: "Scan watchlists",
    prompt: "Scan all active watchlists",
    description: "Pull fresh buyer signals now",
    icon: "radio" as const,
  },
  {
    title: "Top buyer leads",
    prompt: "Show top 5 buyer leads",
    description: "Highest intent buyers to contact",
    icon: "inbox" as const,
  },
] as const;

export const QUICK_PROMPTS = [
  "What needs me today?",
  "Scan all active watchlists",
  "Show top 5 buyer leads",
  "Draft Sellbird outreach for PakCraft Studio",
] as const;
