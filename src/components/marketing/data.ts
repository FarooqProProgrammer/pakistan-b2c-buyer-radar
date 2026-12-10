// Content for the public marketing site. Prices are placeholders: set your own before launch.

export const SOURCES = [
  "Facebook groups",
  "Instagram",
  "TikTok comments",
  "OLX Wanted",
  "Daraz Q&A",
  "Reddit r/pakistan",
  "X / Twitter",
  "YouTube comments",
  "PakWheels forums",
  "Zameen forums",
  "Telegram channels",
  "Quora & Urdu forums",
  "LinkedIn posts",
  "Upwork jobs",
];

/** Parts of a post: plain strings, or {mark} for a buyer-intent phrase. */
export type Segment = string | { mark: string };

export interface DemoPost {
  source: string;
  city: string;
  ago: string;
  author: string;
  text: Segment[];
  score: number;
  product: string;
  budget?: string;
  reply: string;
}

export const DEMO_POSTS: DemoPost[] = [
  {
    source: "Facebook group",
    city: "Lahore",
    ago: "2 min ago",
    author: "Hamza R.",
    text: [
      "Bhai log ",
      { mark: "koi reliable dukaan batao" },
      " jahan se ",
      { mark: "iPhone 13 original" },
      " mil jaye, ",
      { mark: "budget 1.2 lakh" },
      " hai",
    ],
    score: 91,
    product: "iPhone 13",
    budget: "PKR 120,000",
    reply:
      "Assalam o Alaikum Hamza! iPhone 13 128GB PTA approved hai, PKR 1,17,500. Lahore mein same-day delivery, COD available.",
  },
  {
    source: "OLX Wanted",
    city: "Karachi",
    ago: "6 min ago",
    author: "Sana K.",
    text: [
      { mark: "Looking to buy" },
      " a breast pump, ",
      { mark: "need it this week" },
      ". Delivery to Gulshan please.",
    ],
    score: 84,
    product: "Breast pump",
    reply:
      "Hi Sana, we have the Medela Swing in stock with delivery to Gulshan in 1–2 days. Cash on delivery is fine.",
  },
  {
    source: "TikTok comment",
    city: "Islamabad",
    ago: "11 min ago",
    author: "@zara.makes",
    text: [
      "Ye lamp ",
      { mark: "kahan se milega?" },
      " Islamabad mein ",
      { mark: "price kya hai" },
    ],
    score: 78,
    product: "Moon lamp",
    reply:
      "Zara, ye moon lamp humare paas PKR 2,450 ka hai. Islamabad delivery 2 din mein, COD bhi hai.",
  },
  {
    source: "Reddit r/pakistan",
    city: "Rawalpindi",
    ago: "18 min ago",
    author: "u/pindi_gamer",
    text: [
      { mark: "Where can I buy" },
      " a PS5 controller in Pindi? ",
      { mark: "Budget around 18k" },
    ],
    score: 73,
    product: "PS5 controller",
    budget: "PKR 18,000",
    reply:
      "We have original DualSense controllers at PKR 17,800 with a 7-day replacement. Delivery to Rawalpindi tomorrow.",
  },
];

export interface Plan {
  id: string;
  name: string;
  monthly: number | null; // PKR; null = contact sales
  blurb: string;
  cta: string;
  href: string;
  featured?: boolean;
  limits: string[];
}

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    monthly: 0,
    blurb: "Try it on one product line.",
    cta: "Start free",
    href: "/sign-up",
    limits: [
      "1 watchlist",
      "50 scored leads a month",
      "5 free sources",
      "Standard scan depth",
      "WhatsApp reply drafts",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    monthly: 4999,
    blurb: "For a shop selling every day.",
    cta: "Start 14-day trial",
    href: "/sign-up?plan=growth",
    featured: true,
    limits: [
      "10 watchlists",
      "1,500 scored leads a month",
      "All 20+ sources",
      "Deep scan depth",
      "Telegram and webhook alerts",
      "Follow-up reminders",
      "Save to Google Drive",
    ],
  },
  {
    id: "scale",
    name: "Scale",
    monthly: 14999,
    blurb: "For teams working leads together.",
    cta: "Start 14-day trial",
    href: "/sign-up?plan=scale",
    limits: [
      "Unlimited watchlists",
      "10,000 scored leads a month",
      "Max scan depth and hourly sweeps",
      "5 team seats with lead assignment",
      "Win-rate and revenue analytics",
      "Competitor monitoring",
    ],
  },
  {
    id: "agency",
    name: "Agency",
    monthly: null,
    blurb: "Run radar for several brands.",
    cta: "Talk to us",
    href: "mailto:sales@example.com",
    limits: [
      "Separate workspace per brand",
      "Custom sources and keywords",
      "API access",
      "Priority support on WhatsApp",
    ],
  },
];

/** Comparison rows: true/false or a short value per plan id. */
export const COMPARISON: {
  group: string;
  rows: { label: string; values: Record<string, string | boolean> }[];
}[] = [
  {
    group: "Finding buyers",
    rows: [
      { label: "Watchlists", values: { starter: "1", growth: "10", scale: "Unlimited", agency: "Unlimited" } },
      { label: "Scored leads a month", values: { starter: "50", growth: "1,500", scale: "10,000", agency: "Custom" } },
      { label: "Sources", values: { starter: "5", growth: "20+", scale: "20+", agency: "20+ and custom" } },
      { label: "Scan depth", values: { starter: "Standard", growth: "Deep", scale: "Max", agency: "Max" } },
      { label: "Roman Urdu and Urdu scoring", values: { starter: true, growth: true, scale: true, agency: true } },
    ],
  },
  {
    group: "Working leads",
    rows: [
      { label: "WhatsApp reply drafts", values: { starter: true, growth: true, scale: true, agency: true } },
      { label: "Reply templates", values: { starter: "3", growth: "Unlimited", scale: "Unlimited", agency: "Unlimited" } },
      { label: "Pipeline board", values: { starter: true, growth: true, scale: true, agency: true } },
      { label: "Follow-up reminders", values: { starter: false, growth: true, scale: true, agency: true } },
      { label: "Team seats", values: { starter: "1", growth: "2", scale: "5", agency: "Custom" } },
    ],
  },
  {
    group: "Alerts and data",
    rows: [
      { label: "Telegram and webhook alerts", values: { starter: false, growth: true, scale: true, agency: true } },
      { label: "CSV export", values: { starter: true, growth: true, scale: true, agency: true } },
      { label: "Save to Google Drive", values: { starter: false, growth: true, scale: true, agency: true } },
      { label: "Analytics: win rate, revenue", values: { starter: false, growth: false, scale: true, agency: true } },
      { label: "API access", values: { starter: false, growth: false, scale: false, agency: true } },
    ],
  },
];

export const FAQS = [
  {
    q: "Does Buyer Radar message people for me?",
    a: "No. It finds the post, scores it and drafts a reply. You read it and send it from your own WhatsApp. Nothing is sent automatically, which keeps your number safe from spam reports.",
  },
  {
    q: "Which posts does it read?",
    a: "Only public posts and comments: public Facebook groups, OLX Wanted ads, Reddit, TikTok and YouTube comments, forums and more. It never logs into your personal accounts or reads private messages.",
  },
  {
    q: "Does it understand Roman Urdu?",
    a: "Yes. Phrases like “kahan se milega”, “budget 15k hai” and “koi dukaan batao” count as buying signals, as do Urdu script and English. It also picks up the city and budget when the post mentions them.",
  },
  {
    q: "How is a lead scored?",
    a: "Each post gets a 0–100 intent score. Asking where to buy, naming a budget or a deadline pushes it up. Sellers advertising their own stock, and posts older than a few days, push it down.",
  },
  {
    q: "How do I pay?",
    a: "Monthly or yearly in PKR. Yearly plans cost the same as 10 months. You can cancel any time from Settings and keep access until the end of the period.",
  },
  {
    q: "Where is my data kept?",
    a: "In your workspace. You can export every lead as CSV at any time, or save backups to your own Google Drive folder.",
  },
];
