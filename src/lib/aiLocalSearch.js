const normalize = (value) => String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tokens = (value) => normalize(value).split(/\s+/).filter((word) => word.length > 1);
const synonymSets = [
  ["payment", "pay", "paid", "invoice", "billing", "amount", "charge", "paise", "पैसे", "भुगतान", "रकम"],
  ["bug", "issue", "problem", "error", "glitch", "दिक्कत", "समस्या", "मसला"],
  ["send", "sent", "deliver", "share", "bhejo", "bheja", "bhejna", "भेजना", "भेजा"],
  ["when", "date", "time", "kab", "कब", "कबतक"],
  ["meeting", "call", "discussion", "baithak", "मीटिंग", "बैठक"],
];
const expanded = (word) => synonymSets.find((set) => set.includes(word)) || [word];
const trigrams = (text) => new Set((`  ${text}  `.match(/.{1,3}/g) || []));
const similarity = (a, b) => {
  const aa = trigrams(a), bb = trigrams(b);
  if (!aa.size || !bb.size) return 0;
  let overlap = 0; aa.forEach((part) => { if (bb.has(part)) overlap += 1; });
  return 2 * overlap / (aa.size + bb.size);
};

export const filterAuthorizedMessages = (messages, permittedChatIds) => {
  const allowed = new Set((permittedChatIds || []).map(String));
  return (messages || []).filter((message) => allowed.has(String(message.chatId)) && typeof message.text === "string" && !message.decryptFailed && !message.isDeleted);
};

export const rankLocalMessages = (messages, query) => {
  const cleanQuery = normalize(query);
  if (!cleanQuery) return [];
  const words = tokens(cleanQuery);
  return (messages || []).map((message) => {
    const text = normalize(message.text);
    const matched = words.reduce((count, word) => count + (expanded(word).some((variant) => text.includes(variant)) ? 1 : 0), 0);
    const fuzzy = Math.max(0, ...words.flatMap(expanded).map((word) => similarity(word, text)));
    const recency = Math.max(0, 1 - (Date.now() - new Date(message.createdAt || 0).getTime()) / (365 * 86400000));
    return { ...message, relevanceScore: matched / Math.max(words.length, 1) * 0.75 + fuzzy * 0.15 + recency * 0.1, matchedCount: matched };
  }).filter((message) => message.matchedCount > 0 || message.relevanceScore >= 0.35)
    .sort((a, b) => b.relevanceScore - a.relevanceScore || new Date(b.createdAt) - new Date(a.createdAt));
};
