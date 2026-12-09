import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, MessageCircle, Search, Star, Users, RefreshCw, Menu } from "lucide-react";
import { axiosInstance } from "../lib/axios.js";
import { useAuthStore } from "../store/useAuthStore.js";
import { useChatStore } from "../store/useChatStore.js";
import { useSlidingSidebarStore } from "../store/useSlidingSidebarStore.js";

const FavoritesContactsPage = () => {
  const navigate = useNavigate();
  const toggleFavorite = useAuthStore((s) => s.toggleFavorite);
  const setSelectedUser = useChatStore((s) => s.setSelectedUser);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res = await axiosInstance.get("/users/favorites", { withCredentials: true });
      const body = res?.data?.data ?? res?.data;
      setItems(Array.isArray(body?.favorites) ? body.favorites : []);
    } catch (e) { setError(e?.response?.data?.message || "Couldn't load your favorites."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((u) => `${u.fullName || ""} ${u.username || ""}`.toLowerCase().includes(q));
  }, [items, query]);
  const message = (user) => { setSelectedUser(user); navigate("/chat"); };
  const remove = async (user) => {
    const id = String(user.id || user._id);
    setBusyId(id);
    try { const ok = await toggleFavorite(id, true); if (ok) setItems((current) => current.filter((u) => String(u.id || u._id) !== id)); }
    finally { setBusyId(""); }
  };
  return <div className="min-h-screen bg-base-100 flex flex-col">
    <header className="sticky top-0 z-20 border-b border-base-300 bg-base-100/90 backdrop-blur px-4 lg:px-8 py-3">
      <div className="max-w-5xl mx-auto flex w-full items-center gap-3">
        <button onClick={() => navigate("/chat")} className="btn btn-ghost btn-sm btn-circle" aria-label="Back to chats"><ArrowLeft className="size-5" /></button>
        <button onClick={() => useSlidingSidebarStore.getState().openMobile()} className="btn btn-ghost btn-sm btn-circle md:hidden" aria-label="Open navigation"><Menu className="size-5" /></button>
        <div className="rounded-xl bg-primary/10 text-primary p-2"><Star className="size-5" /></div>
        <div className="min-w-0"><h1 className="text-lg font-bold leading-tight">Favorites</h1><p className="text-xs text-base-content/60">{items.length} saved {items.length === 1 ? "contact" : "contacts"}</p></div>
        <label className="input input-sm input-bordered ml-auto hidden sm:flex w-64 items-center gap-2 rounded-full"><Search className="size-4 opacity-50" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search favorites" /></label>
        <button onClick={() => void load()} className="btn btn-ghost btn-sm btn-circle" aria-label="Refresh favorites"><RefreshCw className="size-4" /></button>
      </div>
      <label className="input input-sm input-bordered mt-3 flex sm:hidden w-full items-center gap-2 rounded-full"><Search className="size-4 opacity-50" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search favorites" /></label>
    </header>
    <main className="w-full max-w-5xl mx-auto p-4 lg:p-8">
      {loading ? <div className="space-y-3" aria-label="Loading favorites">{[1,2,3,4].map((n) => <div key={n} className="h-20 rounded-2xl bg-base-200 animate-pulse" />)}</div> : error ? <div className="rounded-2xl border border-error/20 bg-error/5 p-8 text-center"><p className="font-semibold">Favorites could not be loaded</p><p className="mt-1 text-sm opacity-60">{error}</p><button onClick={() => void load()} className="btn btn-sm btn-primary mt-4">Try again</button></div> : filtered.length === 0 ? <div className="rounded-2xl border border-base-300 bg-base-200/30 px-6 py-16 text-center"><div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Users className="size-7" /></div><h2 className="mt-4 text-lg font-bold">{query ? "No matching favorites" : "Your Favorites will appear here"}</h2><p className="mx-auto mt-2 max-w-md text-sm text-base-content/60">{query ? "Try another name or username." : "Add your favorite contacts for quick access to the people who matter most."}</p>{!query && <button onClick={() => navigate("/chat?tab=contacts")} className="btn btn-primary btn-sm mt-5">Explore Contacts</button>}</div> : <div className="overflow-hidden rounded-2xl border border-base-300 bg-base-100 divide-y divide-base-300/70">{filtered.map((u) => { const id = String(u.id || u._id); const name = u.fullName || u.username || "User"; const avatar = typeof u.avatar === "string" ? u.avatar : u.avatar?.url; return <article key={id} className="flex min-h-20 items-center gap-3 px-4 py-3 hover:bg-base-200/40 transition-colors"><button onClick={() => message(u)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><div className="relative shrink-0"><div className="avatar"><div className="size-12 rounded-full">{avatar ? <img src={avatar} alt="" /> : <span aria-hidden="true" className="grid size-full place-items-center bg-primary/10 text-primary font-semibold">{name.slice(0, 1).toUpperCase()}</span>}</div></div>{u.isOnline && !u.isOnlineRestricted && <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-base-100 bg-success" />}</div><div className="min-w-0"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-base-content/60">{u.isOnline && !u.isOnlineRestricted ? "Online" : u.isLastSeenRestricted ? "Last seen hidden" : u.username ? `@${u.username}` : ""}</p></div></button><button onClick={() => void remove(u)} disabled={busyId === id} className="btn btn-ghost btn-sm btn-circle text-warning" aria-label={`Remove ${name} from favorites`} title="Remove favorite"><Star className="size-4 fill-current" /></button><button onClick={() => message(u)} className="btn btn-ghost btn-sm btn-circle text-primary" aria-label={`Message ${name}`}><MessageCircle className="size-4" /></button></article>; })}</div>}
    </main>
  </div>;
};

export default FavoritesContactsPage;
