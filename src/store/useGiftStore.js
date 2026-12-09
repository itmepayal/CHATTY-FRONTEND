import { create } from "zustand";
import { axiosInstance } from "../lib/axios.js";
import { customToast as toast } from "../components/toast/customToastService.js";
import { useChatStore } from "./useChatStore.js";
import { useGroupStore } from "./useGroupStore.js";

const initialGiftState = () => ({
  catalog: [],
  categories: [],
  featured: null,
  wallet: null,
  transactions: [],
  sentHistory: [],
  receivedHistory: [],
  favorites: [],
  favoriteIds: new Set(),
  activeCategory: "All",
  searchQuery: "",
  filterType: "all",
  rarityFilter: "all",
  minPrice: "",
  maxPrice: "",
  sortOption: "default",
  txFilter: "all",
  selectedGift: null,
  loading: false,
  loadingMore: false,
  walletLoading: false,
  claimingBonus: false,
  transactionsLoading: false,
  transactionsLoadingMore: false,
  historyLoading: false,
  catalogError: null,
  walletError: null,
  transactionsError: null,
  historyError: null,
  sending: false,
  pendingSendSignature: null,
  pendingIdempotencyKey: null,
  activeTab: "store", // "store" | "wallet" | "sent" | "received" | "favorites"
  celebrationGift: null,
  page: 1,
  totalPages: 1,
  totalGifts: 0,
  hasMore: false,
  txPage: 1,
  txHasMore: false,
  sentPage: 1,
  sentHasMore: false,
  receivedPage: 1,
  receivedHasMore: false,
});

export const useGiftStore = create((set, get) => ({
  ...initialGiftState(),

  reset: () => set(initialGiftState()),
  setTxFilter: (txFilter) => set({ txFilter }),

  setActiveTab: (tab) => set({ activeTab: tab }),
  setActiveCategory: (cat) => set({ activeCategory: cat, selectedGift: null }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setFilterType: (f) => set({ filterType: f }),
  setRarityFilter: (r) => set({ rarityFilter: r }),
  setMinPrice: (p) => set({ minPrice: p }),
  setMaxPrice: (p) => set({ maxPrice: p }),
  setSortOption: (s) => set({ sortOption: s }),
  setSelectedGift: (gift) => set({ selectedGift: gift }),
  setCelebrationGift: (gift) => set({ celebrationGift: gift }),
  dismissCelebration: () => set({ celebrationGift: null }),

  fetchCategories: async () => {
    try {
      const res = await axiosInstance.get("/gifts/categories");
      if (res.data?.data) {
        set({ categories: res.data.data });
      }
    } catch {
      // Categories fallback handled in UI
    }
  },

  fetchCatalog: async (params = {}) => {
    set({ loading: true, catalogError: null });
    try {
      const query = {
        page: 1,
        limit: 600,
        ...params,
      };
      const res = await axiosInstance.get("/gifts", { params: query });
      const items = res.data?.data?.items || res.data?.data?.gifts;
      if (Array.isArray(items)) {
        const pagination = res.data.data.pagination || {};
        set({
          catalog: items,
          page: pagination.page || 1,
          totalPages: pagination.totalPages || 1,
          totalGifts: pagination.total || items.length,
          hasMore: Boolean(pagination.hasMore),
          selectedGift: get().selectedGift || items[0] || null,
          catalogError: null,
        });
      } else {
        throw new Error("Invalid gift catalog response.");
      }
    } catch (err) {
      set({
        catalogError:
          err?.response?.data?.message || "Could not load gift catalog. Please try again.",
      });
    } finally {
      set({ loading: false });
    }
  },

  loadMoreCatalog: async (params = {}) => {
    const { page, totalPages, hasMore, loadingMore, catalog } = get();
    if (!hasMore || loadingMore || page >= totalPages) return;

    set({ loadingMore: true });
    try {
      const nextPage = page + 1;
      const query = {
        page: nextPage,
        limit: 100,
        ...params,
      };
      const res = await axiosInstance.get("/gifts", { params: query });
      if (res.data?.data?.items) {
        const newItems = res.data.data.items;
        const pagination = res.data.data.pagination || {};
        set({
          catalog: [...catalog, ...newItems],
          page: pagination.page || nextPage,
          totalPages: pagination.totalPages || totalPages,
          totalGifts: pagination.total || catalog.length + newItems.length,
          hasMore: Boolean(pagination.hasMore),
        });
      }
    } catch (err) {
      console.error("loadMoreCatalog error:", err);
    } finally {
      set({ loadingMore: false });
    }
  },

  fetchFavorites: async () => {
    try {
      const res = await axiosInstance.get("/gifts/favorites");
      if (res.data?.data) {
        const favs = res.data.data;
        const ids = new Set(favs.map((g) => String(g.id || g._id || g.slug)));
        set({ favorites: favs, favoriteIds: ids });
      }
    } catch {
      // Favorites synced via subsequent actions
    }
  },

  toggleFavorite: async (gift) => {
    if (!gift) return;
    const targetId = String(gift.id || gift._id || gift.slug);
    const targetSlug = gift.slug || targetId;
    const currentFavIds = new Set(get().favoriteIds);
    const isCurrentlyFavorited = currentFavIds.has(targetId) || currentFavIds.has(targetSlug);

    // Optimistic state update
    if (isCurrentlyFavorited) {
      currentFavIds.delete(targetId);
      currentFavIds.delete(targetSlug);
      set({
        favoriteIds: new Set(currentFavIds),
        favorites: get().favorites.filter(
          (f) => String(f.id || f._id) !== targetId && f.slug !== targetSlug,
        ),
        catalog: get().catalog.map((item) =>
          String(item.id || item._id) === targetId || item.slug === targetSlug
            ? { ...item, isFavorited: false }
            : item,
        ),
      });
    } else {
      currentFavIds.add(targetId);
      currentFavIds.add(targetSlug);
      set({
        favoriteIds: new Set(currentFavIds),
        favorites: [{ ...gift, isFavorited: true }, ...get().favorites],
        catalog: get().catalog.map((item) =>
          String(item.id || item._id) === targetId || item.slug === targetSlug
            ? { ...item, isFavorited: true }
            : item,
        ),
      });
    }

    try {
      const res = await axiosInstance.post(`/gifts/favorites/toggle/${targetSlug}`);
      if (res.data?.data?.isFavorited) {
        toast.success(`Saved "${gift.name}" to favorites!`);
      } else {
        toast.success(`Removed "${gift.name}" from favorites.`);
      }
    } catch {
      // Revert on error
      get().fetchFavorites();
      toast.error("Could not update favorites.");
    }
  },

  fetchFeatured: async () => {
    try {
      const res = await axiosInstance.get("/gifts/featured");
      if (res.data?.data) {
        set({ featured: res.data.data });
      }
    } catch {
      // Highlights are optional
    }
  },

  fetchWallet: async () => {
    set({ walletLoading: true, walletError: null });
    try {
      const res = await axiosInstance.get("/gifts/wallet/me");
      if (res.data?.data) {
        set({ wallet: res.data.data, walletError: null });
      }
    } catch (err) {
      set({
        walletError: err?.response?.data?.message || "Could not load wallet balance.",
      });
    } finally {
      set({ walletLoading: false });
    }
  },

  applyRealtimeWalletUpdate: (payload) => {
    if (!payload || typeof payload !== "object") return;
    set((state) => {
      const base = state.wallet || {};
      const nextBalance =
        typeof payload.balance === "number" ? payload.balance : base.balance;
      return {
        wallet: {
          ...base,
          ...payload,
          ...(typeof nextBalance === "number"
            ? { balance: nextBalance, availableBalance: nextBalance }
            : {}),
        },
        walletError: null,
      };
    });
  },

  applyRealtimeTransaction: (payload) => {
    const tx = payload?.transaction || (payload?.id || payload?._id ? payload : null);
    if (!tx) return;
    const txId = String(tx.id || tx._id || "");
    if (!txId) return;
    set((state) => {
      const exists = state.transactions.some(
        (item) => String(item.id || item._id) === txId,
      );
      return {
        transactions: exists ? state.transactions : [tx, ...state.transactions],
      };
    });
    if (payload?.wallet) {
      get().applyRealtimeWalletUpdate(payload.wallet);
    }
  },

  claimDailyBonus: async () => {
    if (get().claimingBonus) return false;
    set({ claimingBonus: true });
    try {
      const res = await axiosInstance.post("/gifts/wallet/claim-daily-bonus");
      if (res.data?.data) {
        const d = res.data.data;
        set((state) => ({
          wallet: {
            ...(state.wallet || {}),
            balance: d.balance,
            availableBalance: d.availableBalance ?? d.balance,
            canClaimDailyBonus: false,
            nextClaimAvailableAt: d.nextClaimAvailableAt,
            totalCredits:
              typeof state.wallet?.totalCredits === "number"
                ? state.wallet.totalCredits + (Number(d.claimedAmount) || 100)
                : state.wallet?.totalCredits,
          },
          walletError: null,
        }));
        if (d.transaction) {
          get().applyRealtimeTransaction(d.transaction);
        }
        toast.success(d.message || "Claimed +100 free coins!");
        void get().fetchWallet();
        void get().fetchTransactions({ page: 1 });
        return true;
      }
      return false;
    } catch (err) {
      const msg = err.response?.data?.message || "Unable to claim bonus right now.";
      toast.error(msg);
      return false;
    } finally {
      set({ claimingBonus: false });
    }
  },

  fetchTransactions: async ({ page = 1, append = false, type } = {}) => {
    const activeFilter = type ?? get().txFilter ?? "all";
    set(
      append
        ? { transactionsLoadingMore: true, transactionsError: null }
        : { transactionsLoading: true, transactionsError: null },
    );
    try {
      const params = { page, limit: 20 };
      if (activeFilter && activeFilter !== "all") params.type = activeFilter;
      const res = await axiosInstance.get("/gifts/wallet/transactions", { params });
      const data = res.data?.data;
      if (data && Array.isArray(data.items)) {
        const pagination = data.pagination || {};
        set((state) => {
          const merged = append
            ? [
                ...state.transactions,
                ...data.items.filter(
                  (n) =>
                    !state.transactions.some(
                      (e) => String(e.id || e._id) === String(n.id || n._id),
                    ),
                ),
              ]
            : data.items;
          return {
            transactions: merged,
            txPage: pagination.page || page,
            txHasMore: Boolean(pagination.hasMore),
            transactionsError: null,
          };
        });
      }
    } catch (err) {
      set({
        transactionsError:
          err?.response?.data?.message || "Could not load transactions.",
      });
    } finally {
      set({
        transactionsLoading: false,
        transactionsLoadingMore: false,
      });
    }
  },

  fetchSentHistory: async ({ page = 1, append = false } = {}) => {
    set({ historyLoading: !append, historyError: null });
    try {
      const res = await axiosInstance.get("/gifts/history/sent", {
        params: { page, limit: 20 },
      });
      const data = res.data?.data;
      if (data && Array.isArray(data.items)) {
        const pagination = data.pagination || {};
        set((state) => ({
          sentHistory: append ? [...state.sentHistory, ...data.items] : data.items,
          sentPage: pagination.page || page,
          sentHasMore: Boolean(pagination.hasMore),
        }));
      }
    } catch (err) {
      set({
        historyError: err?.response?.data?.message || "Could not load sent gift history.",
      });
    } finally {
      set({ historyLoading: false });
    }
  },

  fetchReceivedHistory: async ({ page = 1, append = false } = {}) => {
    set({ historyLoading: !append, historyError: null });
    try {
      const res = await axiosInstance.get("/gifts/history/received", {
        params: { page, limit: 20 },
      });
      const data = res.data?.data;
      if (data && Array.isArray(data.items)) {
        const pagination = data.pagination || {};
        set((state) => ({
          receivedHistory: append
            ? [...state.receivedHistory, ...data.items]
            : data.items,
          receivedPage: pagination.page || page,
          receivedHasMore: Boolean(pagination.hasMore),
        }));
      }
    } catch (err) {
      set({
        historyError: err?.response?.data?.message || "Could not load received gift history.",
      });
    } finally {
      set({ historyLoading: false });
    }
  },

  sendGift: async ({
    recipientId = null,
    groupId = null,
    giftId,
    giftSlug = "",
    personalMessage = "",
    chatType = "direct",
    parentMessageId = null,
  }) => {
    if (get().sending) return { success: false };
    const signature = JSON.stringify({
      recipientId: recipientId || "",
      groupId: groupId || "",
      giftId: String(giftId || giftSlug || ""),
      personalMessage: personalMessage?.trim() || "",
      chatType,
      parentMessageId: parentMessageId || "",
    });
    const prevSig = get().pendingSendSignature;
    const idempotencyKey =
      prevSig === signature && get().pendingIdempotencyKey
        ? get().pendingIdempotencyKey
        : `gift_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

    set({
      sending: true,
      pendingSendSignature: signature,
      pendingIdempotencyKey: idempotencyKey,
    });
    try {
      const res = await axiosInstance.post("/gifts/send", {
        recipientId,
        groupId,
        giftId,
        giftSlug,
        personalMessage: personalMessage?.trim() || "",
        idempotencyKey,
        chatType,
        parentMessageId: parentMessageId || undefined,
      });

      if (res.data?.data) {
        const { wallet, gift, message, transaction } = res.data.data;
        if (wallet) {
          get().applyRealtimeWalletUpdate(wallet);
        }
        if (transaction) {
          get().applyRealtimeTransaction(transaction);
        }
        set({
          pendingSendSignature: null,
          pendingIdempotencyKey: null,
          celebrationGift: gift,
        });

        // Update local sent history & authoritative wallet
        void get().fetchWallet();
        void get().fetchSentHistory();
        void get().fetchTransactions({ page: 1 });

        // Authoritative & immediate update to active conversation
        if (message) {
          if (parentMessageId) {
            // Thread reply: update activeThread if open, and update parent message's threadReplyCount
            if (chatType === "direct") {
              const activeThread = useChatStore.getState().activeThread;
              if (
                activeThread &&
                String(activeThread.parentMessage?.id || activeThread.parentMessage?._id) ===
                  String(parentMessageId)
              ) {
                const exists = (activeThread.replies || []).some(
                  (r) => String(r.id || r._id) === String(message.id || message._id),
                );
                if (!exists) {
                  useChatStore.setState((st) => ({
                    activeThread: {
                      ...st.activeThread,
                      replies: [...(st.activeThread.replies || []), message],
                      totalReplies: (st.activeThread.totalReplies || 0) + 1,
                    },
                  }));
                }
              }
              useChatStore.setState((st) => ({
                messages: (st.messages || []).map((m) =>
                  String(m.id || m._id) === String(parentMessageId)
                    ? { ...m, threadReplyCount: (m.threadReplyCount || 0) + 1 }
                    : m,
                ),
              }));
              useChatStore.getState().openThread?.(parentMessageId);
            } else {
              const activeThread = useGroupStore.getState().activeThread;
              if (
                activeThread &&
                String(activeThread.parentMessage?.id || activeThread.parentMessage?._id) ===
                  String(parentMessageId)
              ) {
                const exists = (activeThread.replies || []).some(
                  (r) => String(r.id || r._id) === String(message.id || message._id),
                );
                if (!exists) {
                  useGroupStore.setState((st) => ({
                    activeThread: {
                      ...st.activeThread,
                      replies: [...(st.activeThread.replies || []), message],
                      totalReplies: (st.activeThread.totalReplies || 0) + 1,
                    },
                  }));
                }
              }
              useGroupStore.setState((st) => ({
                groupMessages: (st.groupMessages || []).map((m) =>
                  String(m.id || m._id) === String(parentMessageId)
                    ? { ...m, threadReplyCount: (m.threadReplyCount || 0) + 1 }
                    : m,
                ),
              }));
              useGroupStore.getState().openThread?.(groupId, parentMessageId);
            }
          } else {
            // Top-level message: update conversation messages list
            if (chatType === "direct" && recipientId) {
              const chatStore = useChatStore.getState();
              if (
                chatStore.selectedUser &&
                String(chatStore.selectedUser._id || chatStore.selectedUser.id) === String(recipientId)
              ) {
                const exists = chatStore.messages.some(
                  (m) => String(m.id || m._id) === String(message.id || message._id),
                );
                if (!exists) {
                  useChatStore.setState((st) => ({
                    messages: [...st.messages, message],
                  }));
                }
              }
            } else if (chatType === "group" && groupId) {
              const groupStore = useGroupStore.getState();
              if (
                groupStore.selectedGroup &&
                String(groupStore.selectedGroup._id || groupStore.selectedGroup.id) === String(groupId)
              ) {
                const exists = (groupStore.groupMessages || []).some(
                  (m) => String(m.id || m._id) === String(message.id || message._id),
                );
                if (!exists) {
                  useGroupStore.setState((st) => ({
                    groupMessages: [...(st.groupMessages || []), message],
                  }));
                }
              }
            }
          }
        }

        toast.success(`Sent ${gift?.name || "gift"} successfully!`);
        return { success: true, message, gift, wallet };
      }
      return { success: false };
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Failed to send gift.";
      toast.error(msg);
      throw err;
    } finally {
      set({ sending: false });
    }
  },

  // Admin Actions
  updateGiftPrice: async (idOrSlug, coinPrice) => {
    try {
      const res = await axiosInstance.patch(`/gifts/admin/${idOrSlug}`, {
        coinPrice: Number(coinPrice),
      });
      if (res.data?.data) {
        const updated = res.data.data;
        set({
          catalog: get().catalog.map((g) =>
            g.slug === updated.slug || String(g.id || g._id) === String(updated.id || updated._id)
              ? { ...g, coinPrice: updated.coinPrice }
              : g,
          ),
          selectedGift:
            get().selectedGift?.slug === updated.slug
              ? { ...get().selectedGift, coinPrice: updated.coinPrice }
              : get().selectedGift,
        });
        toast.success(`Updated ${updated.name} price to ${updated.coinPrice} coins.`);
        return updated;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update gift price.");
      throw err;
    }
  },

  creditWalletCoins: async (userId, amount, reason = "Admin adjustment") => {
    try {
      const res = await axiosInstance.post("/gifts/admin/wallet/credit", {
        userId,
        amount: Number(amount),
        reason,
      });
      if (res.data?.data) {
        toast.success(`Credited ${amount} coins successfully.`);
        get().fetchWallet();
        return res.data.data;
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to credit coins.");
      throw err;
    }
  },
}));
