import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, Search, Sparkles } from "lucide-react";
import { AIPageHeader } from "../AIPageHeader";
import { PrimaryButton } from "../../chat-ui";
import { useChatStore } from "../../../store/useChatStore.js";
import { useGroupStore } from "../../../store/useGroupStore.js";
import { useAuthStore } from "../../../store/useAuthStore.js";
import { useChatSearch } from "../../../hooks/useChatSearch.js";
import { axiosInstance } from "../../../lib/axios.js";
import { decryptDmList, decryptGroupList } from "../../../lib/e2eeMessages.js";
import { filterAuthorizedMessages } from "../../../lib/aiLocalSearch.js";

const idOf = (value) => String(value?._id ?? value?.id ?? value ?? "");
const highlight = (text, query) => {
  const words = query.trim().split(/\s+/).filter((word) => word.length > 2).slice(0, 6);
  if (!words.length) return text;
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const splitRegex = new RegExp(`(${escaped})`, "ig");
  const matchRegex = new RegExp(`^(?:${escaped})$`, "i");
  return String(text).split(splitRegex).map((part, index) => matchRegex.test(part) ? <mark key={index} className="rounded bg-primary/25 text-base-content">{part}</mark> : part);
};

export const SearchScreen = ({ onBack, onClose }) => {
  const directMessages = useChatStore((state) => state.messages);
  const selectedUser = useChatStore((state) => state.selectedUser);
  const groupMessages = useGroupStore((state) => state.groupMessages);
  const selectedGroup = useGroupStore((state) => state.selectedGroup);
  const contacts = useChatStore((state) => state.users || []);
  const authUser = useAuthStore((state) => state.authUser);
  const socket = useAuthStore((state) => state.socket);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sender, setSender] = useState("");
  const [chatFilter, setChatFilter] = useState("");
  const [indexedMessages, setIndexedMessages] = useState([]);
  const [indexLoading, setIndexLoading] = useState(false);
  const [indexError, setIndexError] = useState("");
  const [refreshIndex, setRefreshIndex] = useState(0);
  const peerChats = useChatStore((state) => state.users || []);
  const availableGroups = useGroupStore((state) => state.groups || []);
  const permittedChatIds = useMemo(() => [
    ...peerChats.map(idOf), ...availableGroups.map(idOf), idOf(selectedUser), idOf(selectedGroup),
  ].filter(Boolean), [peerChats, availableGroups, selectedUser, selectedGroup]);

  useEffect(() => {
    if (!authUser) return undefined;
    const controller = new AbortController();
    let cancelled = false;
    setIndexLoading(true); setIndexError("");
    const peers = (peerChats || []).filter((user) => idOf(user) && idOf(user) !== idOf(authUser));
    const groups = (availableGroups || []).filter((group) => idOf(group));
    const jobs = [
      ...peers.map((peer) => async () => {
        const peerId = idOf(peer);
        try {
          const response = await axiosInstance.get(`/messages/${peerId}`, { signal: controller.signal });
          const raw = response?.data?.data || [];
          const decrypted = await decryptDmList(Array.isArray(raw) ? raw : [], idOf(authUser), peerId);
          return decrypted.map((message) => ({ ...message, chatType: "direct", chatId: peerId, chatName: peer.fullName || peer.username || "Direct chat", senderName: idOf(message.senderId) === idOf(authUser) ? "You" : message.sender?.fullName || peer.fullName || "Contact" }));
        } catch (error) { if (!controller.signal.aborted && !error?.response && error?.code !== "ERR_CANCELED") setIndexError("Cannot reach the server. Is the backend running?"); return []; }
      }),
      ...groups.map((group) => async () => {
        const groupId = idOf(group);
        const items = [];
        let before = null;
        try {
          for (let page = 0; page < 50 && !controller.signal.aborted; page += 1) {
            const response = await axiosInstance.get(`/groups/${groupId}/messages`, { params: { limit: 200, ...(before ? { before } : {}) }, signal: controller.signal });
            const raw = response?.data?.data || [];
            if (!Array.isArray(raw) || raw.length === 0) break;
            const decrypted = await decryptGroupList(raw, groupId);
            items.push(...decrypted.map((message) => ({ ...message, chatType: "group", chatId: groupId, chatName: group.name || group.groupName || "Group", senderName: message.sender?.fullName || (idOf(message.senderId) === idOf(authUser) ? "You" : "Group member") })));
            if (raw.length < 200) break;
            before = raw.reduce((oldest, message) => !oldest || new Date(message.createdAt) < new Date(oldest) ? message.createdAt : oldest, null);
            if (!before) break;
          }
        } catch (error) { if (!controller.signal.aborted && !error?.response && error?.code !== "ERR_CANCELED") setIndexError("Cannot reach the server. Is the backend running?"); }
        return items;
      }),
    ];
    (async () => {
      const output = [];
      let next = 0;
      const workers = Array.from({ length: Math.min(4, jobs.length) }, async () => {
        while (next < jobs.length && !controller.signal.aborted) {
          const index = next++;
          output.push(...await jobs[index]());
        }
      });
      await Promise.all(workers);
      if (!cancelled && !controller.signal.aborted) {
        setIndexedMessages(output.filter((message) => typeof message.text === "string" && !message.decryptFailed && !message.isDeleted));
        setIndexLoading(false);
      }
    })().catch(() => { if (!cancelled) { setIndexError("Could not load local chat messages. Retry search indexing."); setIndexLoading(false); } });
    return () => { cancelled = true; controller.abort(); };
  }, [authUser, peerChats, availableGroups, refreshIndex]);

  useEffect(() => {
    const clearIndex = () => setIndexedMessages([]);
    window.addEventListener("chatty:ai-data-purged", clearIndex);
    return () => window.removeEventListener("chatty:ai-data-purged", clearIndex);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setRefreshIndex((value) => value + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    let timer = null;
    const refreshForMessageChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRefreshIndex((value) => value + 1), 300);
    };
    const events = ["newMessage", "messageEdited", "messageDeleted", "messageDeletedForMe", "group:newMessage", "group:messageEdited", "group:messageDeleted", "group:messageDeletedForMe", "group:memberRemoved", "group:memberLeft", "group:memberDeleted"];
    events.forEach((event) => socket.on(event, refreshForMessageChange));
    return () => {
      events.forEach((event) => socket.off(event, refreshForMessageChange));
      window.clearTimeout(timer);
    };
  }, [socket]);
  const corpus = useMemo(() => {
    const active = [
    ...(directMessages || []).map((message) => ({ ...message, chatType: "direct", chatId: idOf(selectedUser), chatName: selectedUser?.fullName || selectedUser?.username || "Direct chat", senderName: idOf(message.senderId) === idOf(authUser) ? "You" : message.sender?.fullName || selectedUser?.fullName || contacts.find((user) => idOf(user) === idOf(message.senderId))?.fullName || "Contact" })),
    ...(groupMessages || []).map((message) => ({ ...message, chatType: "group", chatId: idOf(selectedGroup), chatName: selectedGroup?.name || selectedGroup?.groupName || "Group chat", senderName: message.sender?.fullName || (idOf(message.senderId) === idOf(authUser) ? "You" : "Group member") })),
    ];
    const safeIndex = filterAuthorizedMessages(indexedMessages, permittedChatIds);
    const byId = new Map(safeIndex.map((message) => [idOf(message), message]));
    active.forEach((message) => byId.set(idOf(message), { ...byId.get(idOf(message)), ...message }));
    return [...byId.values()];
  }, [indexedMessages, permittedChatIds, directMessages, selectedUser, groupMessages, selectedGroup, authUser, contacts]);
  const { results, total, loading, answer, loadMore } = useChatSearch(corpus, query, { scope, from, to, sender, chatId: chatFilter });
  const senderOptions = useMemo(() => [...new Map(corpus.map((message) => [idOf(message.senderId), { id: idOf(message.senderId), name: message.senderName }]).filter(([id]) => id)).values()], [corpus]);
  const chatOptions = useMemo(() => [...new Map(corpus.map((message) => [message.chatId, { id: message.chatId, name: message.chatName, type: message.chatType }])).values()], [corpus]);

  const openMessage = (message) => {
    const targetId = idOf(message);
    const jump = () => window.dispatchEvent(new CustomEvent("chatty:jump-to-message", { detail: { messageId: targetId, chatType: message.chatType, chatId: message.chatId } }));
    const injectMessage = (store, field) => store.setState((state) => {
      const list = state[field] || [];
      if (list.some((item) => idOf(item) === targetId)) return state;
      return { [field]: [...list, message].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)) };
    });
    const pollForMessage = (store, field) => {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts += 1;
        const list = store.getState()[field] || [];
        if (list.some((item) => idOf(item) === targetId)) { window.clearInterval(timer); jump(); }
        else if (attempts >= 50) { window.clearInterval(timer); injectMessage(store, field); jump(); }
      }, 100);
    };
    if (message.chatType === "direct") {
      const peer = peerChats.find((user) => idOf(user) === String(message.chatId));
      if (peer) { useChatStore.getState().setSelectedUser(peer); pollForMessage(useChatStore, "messages"); }
    } else {
      const group = availableGroups.find((item) => idOf(item) === String(message.chatId));
      if (group) useGroupStore.getState().selectGroup(group).then(() => { injectMessage(useGroupStore, "groupMessages"); jump(); });
    }
    onClose?.();
  };

  return <div className="flex h-full min-h-0 flex-col">
    <AIPageHeader title="Natural Language Chat Search" subtitle="Search decrypted messages locally on this device" badge="Private · 0 tokens" onBack={onBack} />
    <div className="mb-3 rounded-lg border border-info/20 bg-info/5 p-2.5 text-[11px] leading-relaxed text-base-content/70">Search is local-only: authorized chat history is fetched to this browser and decrypted here; only ciphertext for E2EE messages is stored on the server. Your query and decrypted text never go to the server. Results use 0 AI tokens. {indexLoading ? "Building local search index…" : `${corpus.length.toLocaleString()} locally indexed messages.`} <button type="button" onClick={() => setRefreshIndex((value) => value + 1)} className="ml-1 underline">Refresh</button></div>
    {indexError && <div role="alert" className="mb-2 text-xs text-error">{indexError}</div>}
    <form onSubmit={(event) => event.preventDefault()} className="mb-3 flex shrink-0 items-center gap-2">
      <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-base-content/40" /><input aria-label="Search loaded chats" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ask about your chats, e.g. what did Rahul say about the payment bug?" className="w-full rounded-xl border border-base-300 bg-base-200/50 py-2.5 pl-10 pr-3 text-xs text-base-content focus:border-primary focus:outline-none" /></div>
      <PrimaryButton type="submit" size="sm" loading={loading} icon={Sparkles}>Search</PrimaryButton>
    </form>
    <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <select aria-label="Search scope" value={scope} onChange={(event) => setScope(event.target.value)} className="select select-bordered select-xs"><option value="all">All loaded chats</option><option value="direct">Direct chat</option><option value="group">Group</option></select>
      <select aria-label="Filter by chat or group" value={chatFilter} onChange={(event) => setChatFilter(event.target.value)} className="select select-bordered select-xs"><option value="">Any chat or group</option>{chatOptions.map((chat) => <option key={chat.id} value={chat.id}>{chat.name} · {chat.type}</option>)}</select>
      <select aria-label="Filter by sender" value={sender} onChange={(event) => setSender(event.target.value)} className="select select-bordered select-xs"><option value="">All senders</option>{senderOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
      <input aria-label="From date" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="input input-bordered input-xs" />
      <input aria-label="To date" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="input input-bordered input-xs" />
    </div>
    <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
      {query.trim() && answer && <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs"><div className="mb-1 flex items-center gap-1 font-semibold text-primary"><Sparkles className="size-3.5" />Local result summary</div>{answer}</div>}
      {!query.trim() ? <div className="rounded-xl border border-dashed border-base-300 p-8 text-center text-xs text-base-content/50">Search messages from your chats. Decrypted content is indexed only in memory on this device.</div> : loading || indexLoading ? <div className="animate-pulse space-y-2"><div className="h-16 rounded-lg bg-base-200" /><div className="h-16 rounded-lg bg-base-200" /></div> : results.length === 0 ? <div className="rounded-xl border border-dashed border-base-300 p-8 text-center text-xs text-base-content/60">No messages matched. Try different words.</div> : results.map((match) => <article key={`${match.chatType}-${idOf(match)}`} className="rounded-xl border border-base-300/80 bg-base-100 p-3 shadow-2xs">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 text-[11px] text-base-content/55"><span className="font-semibold text-primary">{match.chatName}</span><span>{match.senderName}</span><time>{match.createdAt ? new Date(match.createdAt).toLocaleString() : ""}</time></div>
        <p className="text-xs leading-relaxed text-base-content">{highlight(match.text, query)}</p>
        <div className="mt-2 flex items-center justify-between"><span className="text-[10px] text-base-content/45">Relevance {Math.round(match.relevanceScore * 100)}% · source {idOf(match).slice(-8)}</span><button type="button" onClick={() => openMessage(match)} className="btn btn-ghost btn-xs text-primary">Open in chat <ArrowRight className="size-3" /></button></div>
      </article>)}
      {results.length < total && <button type="button" onClick={loadMore} className="btn btn-ghost btn-sm mx-auto block text-primary">Load more</button>}
    </div>
  </div>;
};

export default SearchScreen;
