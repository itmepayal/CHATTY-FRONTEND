import { useEffect, useMemo, useState } from "react";
import { rankLocalMessages } from "../lib/aiLocalSearch.js";

export function useChatSearch(messages, query, filters) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [answer, setAnswer] = useState("");
  const corpus = useMemo(() => (messages || []).filter((m) => m && m.text && !m.decryptFailed && !m.isDeleted), [messages]);
  useEffect(() => {
    const controller = new AbortController();
    if (!query.trim()) { setResults([]); setAnswer(""); setLoading(false); return () => controller.abort(); }
    setLoading(true); setPage(1);
    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      const scored = rankLocalMessages(corpus, query);
      if (!controller.signal.aborted) {
        setResults(scored); setAnswer(scored.length ? `Found ${scored.length} locally loaded message${scored.length === 1 ? "" : "s"}. Sources: ${scored.slice(0, 3).map((item) => item.id || item._id).join(", ")}.` : "");
        setLoading(false);
      }
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [corpus, query]);
  const filtered = useMemo(() => (results || []).filter((message) => {
    const date = new Date(message.createdAt || 0);
    if (filters?.from && date < new Date(`${filters.from}T00:00:00`)) return false;
    if (filters?.to && date > new Date(`${filters.to}T23:59:59`)) return false;
    if (filters?.sender && String(message.senderId?._id || message.senderId?.id || message.senderId) !== String(filters.sender)) return false;
    if (filters?.scope && filters.scope !== "all" && message.chatType !== filters.scope) return false;
    if (filters?.chatId && String(message.chatId) !== String(filters.chatId)) return false;
    return true;
  }), [results, filters]);
  return { results: filtered.slice(0, page * 20), total: filtered.length, loading, answer, loadMore: () => setPage((current) => current + 1) };
}
