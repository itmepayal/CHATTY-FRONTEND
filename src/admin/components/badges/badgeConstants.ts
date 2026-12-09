export const BADGE_CATEGORIES = [
  { value: "all", label: "All Categories" },
  { value: "messaging", label: "Messaging" },
  { value: "social", label: "Social" },
  { value: "group", label: "Groups" },
  { value: "community", label: "Community" },
  { value: "engagement", label: "Engagement" },
  { value: "creator", label: "Creator" },
  { value: "activity", label: "Activity" },
  { value: "calling", label: "Calling" },
  { value: "profile", label: "Profile & Identity" },
  { value: "security", label: "Security & Privacy" },
  { value: "premium", label: "Premium" },
  { value: "special_event", label: "Special Event" },
  { value: "official", label: "Official" },
  { value: "admin_awarded", label: "Admin Awarded" },
];

export const BADGE_RARITIES = [
  { value: "all", label: "All Rarities" },
  { value: "common", label: "Common" },
  { value: "uncommon", label: "Uncommon" },
  { value: "rare", label: "Rare" },
  { value: "epic", label: "Epic" },
  { value: "legendary", label: "Legendary" },
  { value: "mythic", label: "Mythic" },
];

export const BADGE_STATUSES = [
  { value: "all", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "draft", label: "Draft" },
  { value: "disabled", label: "Disabled" },
  { value: "archived", label: "Archived" },
];

export const RARITY_PILL_STYLES: Record<string, string> = {
  common: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  uncommon: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  rare: "bg-sky-500/15 text-sky-400 border-sky-500/30",
  epic: "bg-purple-500/15 text-purple-400 border-purple-500/30",
  legendary: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  mythic: "bg-pink-500/15 text-pink-400 border-pink-500/35",
};

export const BADGE_ICON_CHOICES = [
  "Award",
  "Trophy",
  "Crown",
  "ShieldCheck",
  "Sparkles",
  "Flame",
  "Star",
  "Medal",
  "Gem",
  "Zap",
  "Heart",
  "Gift",
  "MessageSquare",
  "MessageCircle",
  "Users",
  "UserPlus",
  "Building2",
  "Smile",
  "Compass",
  "Rocket",
  "Target",
  "PartyPopper",
  "Shield",
  "CheckCircle2",
];

export const CRITERIA_TYPE_OPTIONS = [
  {
    value: "manual",
    label: "Manual Administrative Award",
    automated: false,
    note: "Granted only by authorized admins",
  },
  {
    value: "messages_sent",
    label: "Messages Sent (Auto)",
    automated: true,
    note: "Direct & group messages sent",
  },
  {
    value: "replies_sent",
    label: "Contextual Replies Sent (Auto)",
    automated: true,
    note: "Direct & group message replies",
  },
  {
    value: "stickers_sent",
    label: "Stickers Sent (Auto)",
    automated: true,
    note: "Stickers sent in chats",
  },
  {
    value: "stickers_installed",
    label: "Sticker Packs Installed (Auto)",
    automated: true,
    note: "Sticker Marketplace installs",
  },
  {
    value: "stories_published",
    label: "Stories Published (Auto)",
    automated: true,
    note: "Stories created",
  },
  {
    value: "groups_created",
    label: "Groups Created (Auto)",
    automated: true,
    note: "Group conversations created",
  },
  {
    value: "gifts_sent",
    label: "Virtual Gifts Sent (Auto)",
    automated: true,
    note: "Virtual gifts sent",
  },
  {
    value: "contacts_count",
    label: "Accepted Contacts (Auto)",
    automated: true,
    note: "Verified contacts milestone",
  },
  {
    value: "streak_days",
    label: "Streak Days (Progress / Manual)",
    automated: false,
    note: "No automated daily streak scheduler wired",
  },
  {
    value: "early_registration",
    label: "Early Registration (Cohort / Manual)",
    automated: false,
    note: "Historical cohort badge",
  },
];

export const formatActionLabel = (action?: string | null): string => {
  if (!action) return "Unknown";
  return action.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

export const slugifyBadgeName = (name: string): string =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
