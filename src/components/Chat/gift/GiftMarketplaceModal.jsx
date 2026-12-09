import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Gift,
  Send,
  Sparkles,
  Coins,
  Search,
  Flame,
  Star,
  Crown,
  History,
  Wallet as WalletIcon,
  Heart,
  CheckCircle2,
  AlertCircle,
  Gem,
  RotateCcw,
  Eye,
  EyeOff,
  Edit3,
} from "lucide-react";
import { useGiftStore } from "../../../store/useGiftStore.js";
import { useAuthStore } from "../../../store/useAuthStore.js";
import { useChatStore } from "../../../store/useChatStore.js";
import { GIFT_CATEGORIES as LOCAL_CATEGORIES } from "./giftData.js";
import GiftArtwork from "./GiftArtwork.jsx";
import { getCategoryTheme, getRarityTheme } from "./giftUIHelpers.js";

/**
 * GiftMarketplaceModal
 * Redesigned, fully theme-aware Virtual Gift Marketplace.
 * Dynamically conforms to every application theme (light, dark, coffee, retro, cyberpunk, etc.).
 * Separates gift artwork & metadata from the local viewer's interface theme.
 */
const GiftMarketplaceModal = ({
  isOpen,
  onClose,
  onSendGift,
  recipientName = "Friend",
  recipientAvatar = "",
  recipientId = null,
  groupId = null,
  isGroup = false,
  parentMessageId = null,
  asPage = false,
}) => {
  const authUser = useAuthStore((state) => state.authUser);
  const chatUsers = useChatStore((state) => state.users);
  const getUsers = useChatStore((state) => state.getUsers);
  const isAdmin =
    authUser?.accountType === "admin" ||
    authUser?.role === "admin" ||
    Boolean(authUser?.adminRoles?.length);

  const {
    catalog,
    categories,
    wallet,
    transactions,
    sentHistory,
    receivedHistory,
    favorites,
    favoriteIds,
    activeCategory,
    searchQuery,
    filterType,
    rarityFilter,
    minPrice,
    maxPrice,
    sortOption,
    txFilter,
    selectedGift,
    loading,
    loadingMore,
    walletLoading,
    claimingBonus,
    transactionsLoading,
    transactionsLoadingMore,
    historyLoading,
    catalogError,
    walletError,
    transactionsError,
    historyError,
    hasMore,
    txHasMore,
    txPage,
    totalGifts,
    activeTab,
    sending,
    setActiveTab,
    setActiveCategory,
    setSearchQuery,
    setFilterType,
    setRarityFilter,
    setMinPrice,
    setMaxPrice,
    setSortOption,
    setTxFilter,
    setSelectedGift,
    fetchCatalog,
    loadMoreCatalog,
    fetchCategories,
    fetchWallet,
    claimDailyBonus,
    fetchTransactions,
    fetchSentHistory,
    fetchReceivedHistory,
    fetchFavorites,
    toggleFavorite,
    sendGift,
    updateGiftPrice,
  } = useGiftStore();

  const [note, setNote] = useState("");
  const [isPreviewAnimating, setIsPreviewAnimating] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [selectedTxDetail, setSelectedTxDetail] = useState(null);
  const [chosenRecipientId, setChosenRecipientId] = useState("");
  const [adminPriceInput, setAdminPriceInput] = useState("");
  const [isAdminEditingPrice, setIsAdminEditingPrice] = useState(false);
  const searchInputRef = useRef(null);

  const needsRecipientPicker = !isGroup && !recipientId && !groupId;
  const availableContacts = useMemo(
    () =>
      (Array.isArray(chatUsers) ? chatUsers : []).filter(
        (u) => String(u?._id || u?.id || "") !== String(authUser?._id || authUser?.id || ""),
      ),
    [chatUsers, authUser],
  );
  const pickedRecipient = useMemo(
    () =>
      availableContacts.find(
        (u) => String(u?._id || u?.id) === String(chosenRecipientId),
      ) || null,
    [availableContacts, chosenRecipientId],
  );
  const effectiveRecipientId = isGroup ? null : recipientId || chosenRecipientId || null;
  const effectiveRecipientName = recipientId
    ? recipientName
    : pickedRecipient?.fullName || pickedRecipient?.username || "Select recipient";
  const effectiveRecipientAvatar = recipientId
    ? recipientAvatar
    : pickedRecipient?.profilePic || pickedRecipient?.avatar?.url || "";

  // Load initial data on modal open
  useEffect(() => {
    if (isOpen) {
      fetchCategories();
      fetchCatalog();
      fetchWallet();
      fetchFavorites();
      if (needsRecipientPicker && availableContacts.length === 0) {
        void getUsers?.({ silent: true });
      }
    }
  }, [
    isOpen,
    fetchCategories,
    fetchCatalog,
    fetchWallet,
    fetchFavorites,
    needsRecipientPicker,
    availableContacts.length,
    getUsers,
  ]);

  // When switching tabs, load appropriate sub-records
  useEffect(() => {
    if (!isOpen) return;
    if (activeTab === "wallet") fetchTransactions({ page: 1, type: txFilter });
    if (activeTab === "sent") fetchSentHistory({ page: 1 });
    if (activeTab === "received") fetchReceivedHistory({ page: 1 });
    if (activeTab === "favorites") fetchFavorites();
  }, [
    activeTab,
    isOpen,
    txFilter,
    fetchTransactions,
    fetchSentHistory,
    fetchReceivedHistory,
    fetchFavorites,
  ]);

  // Real backend catalog items only (never fall back to fake mock gifts)
  const sourceItems = useMemo(() => {
    return Array.isArray(catalog) ? catalog : [];
  }, [catalog]);

  const sourceCategories = useMemo(() => {
    return categories && categories.length > 0 ? categories : LOCAL_CATEGORIES;
  }, [categories]);

  // Compute actual dynamic count per category directly from sourceItems
  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const g of sourceItems) {
      const cat = g.category || "Other";
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [sourceItems]);

  // Auto-select first gift if none selected
  useEffect(() => {
    if (!selectedGift && sourceItems.length > 0) {
      setSelectedGift(sourceItems[0]);
    }
  }, [selectedGift, sourceItems, setSelectedGift]);

  // Update admin input when selected gift changes
  useEffect(() => {
    if (selectedGift) {
      setAdminPriceInput(String(selectedGift.coinPrice || ""));
      setIsAdminEditingPrice(false);
    }
  }, [selectedGift]);

  // Comprehensive Client-side Filtering & Sorting
  const filteredGifts = useMemo(() => {
    let list = [...sourceItems];

    // 1. Category Filter
    if (
      activeCategory &&
      activeCategory !== "All" &&
      activeCategory !== "all"
    ) {
      list = list.filter(
        (g) =>
          g.category?.toLowerCase() === activeCategory.toLowerCase() ||
          g.subcategory?.toLowerCase() === activeCategory.toLowerCase(),
      );
    }

    // 2. Search Filter (instant substring search)
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (g) =>
          g.name?.toLowerCase().includes(q) ||
          g.description?.toLowerCase().includes(q) ||
          (Array.isArray(g.tags) &&
            g.tags.some((t) => t.toLowerCase().includes(q))),
      );
    }

    // 3. Quick Badges / Feature Filters
    if (filterType === "trending") list = list.filter((g) => g.isTrending);
    else if (filterType === "popular") list = list.filter((g) => g.isPopular);
    else if (filterType === "premium") list = list.filter((g) => g.isPremium);
    else if (filterType === "limited")
      list = list.filter((g) => g.isLimitedEdition);
    else if (filterType === "animated") list = list.filter((g) => g.isAnimated);

    // 4. Rarity Filter
    if (rarityFilter && rarityFilter !== "all") {
      list = list.filter(
        (g) =>
          (g.rarity || "common").toLowerCase() === rarityFilter.toLowerCase(),
      );
    }

    // 5. Price Bounds
    if (minPrice !== "" && !isNaN(Number(minPrice))) {
      list = list.filter((g) => (g.coinPrice || 0) >= Number(minPrice));
    }
    if (maxPrice !== "" && !isNaN(Number(maxPrice))) {
      list = list.filter((g) => (g.coinPrice || 0) <= Number(maxPrice));
    }

    // 6. Sorting
    if (sortOption === "price_asc" || sortOption === "cheapest") {
      list.sort((a, b) => a.coinPrice - b.coinPrice);
    } else if (sortOption === "price_desc" || sortOption === "expensive") {
      list.sort((a, b) => b.coinPrice - a.coinPrice);
    } else if (sortOption === "popular") {
      list.sort((a, b) => (b.isPopular ? 1 : 0) - (a.isPopular ? 1 : 0));
    } else if (sortOption === "trending") {
      list.sort((a, b) => (b.isTrending ? 1 : 0) - (a.isTrending ? 1 : 0));
    } else if (sortOption === "newest") {
      list.sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
      );
    } else {
      list.sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
    }

    return list;
  }, [
    sourceItems,
    activeCategory,
    searchQuery,
    filterType,
    rarityFilter,
    minPrice,
    maxPrice,
    sortOption,
  ]);

  const clearAllFilters = () => {
    setActiveCategory("All");
    setSearchQuery("");
    setFilterType("all");
    setRarityFilter("all");
    setMinPrice("");
    setMaxPrice("");
    setSortOption("default");
  };

  const hasActiveFilters =
    (activeCategory && activeCategory !== "All") ||
    searchQuery.trim() !== "" ||
    filterType !== "all" ||
    rarityFilter !== "all" ||
    minPrice !== "" ||
    maxPrice !== "" ||
    sortOption !== "default";

  if (!isOpen) return null;

  const currentBalance =
    typeof wallet?.balance === "number" ? wallet.balance : null;
  const targetGiftPrice = selectedGift?.coinPrice || 0;
  const hasEnoughCoins =
    currentBalance !== null && currentBalance >= targetGiftPrice;
  const hasTarget = Boolean(isGroup ? groupId : effectiveRecipientId);

  const handleSend = async () => {
    if (!selectedGift || sending) return;
    if (!hasTarget || !hasEnoughCoins) return;

    try {
      const res = await sendGift({
        recipientId: isGroup ? null : effectiveRecipientId,
        groupId: isGroup ? groupId : null,
        giftId: selectedGift._id || selectedGift.id || selectedGift.slug,
        giftSlug: selectedGift.slug || "",
        personalMessage: note.trim(),
        chatType: isGroup ? "group" : "direct",
        parentMessageId: parentMessageId || null,
      });

      if (typeof onSendGift === "function") {
        onSendGift(res?.gift || selectedGift);
      }

      setNote("");
      setShowConfirmModal(false);
      setShowPreviewModal(false);
      if (!asPage) onClose();
    } catch {
      // Error handled by store toast
    }
  };

  const handleAdminSavePrice = async () => {
    const newPrice = Number(adminPriceInput);
    if (isNaN(newPrice) || newPrice < 0 || !selectedGift) return;
    try {
      await updateGiftPrice(
        selectedGift.slug || selectedGift.id || selectedGift._id,
        newPrice,
      );
      setIsAdminEditingPrice(false);
    } catch {
      // Error handled by store toast
    }
  };

  const selectedCategoryTheme = getCategoryTheme(selectedGift?.category);
  const selectedRarityTheme = getRarityTheme(selectedGift?.rarity);

  return (
    <AnimatePresence>
      <div
        className={
          asPage
            ? "min-h-screen pt-20 pb-8 px-2 sm:px-6 flex justify-center bg-base-200/40"
            : "fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-none"
        }
      >
        {!asPage && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-md"
            onClick={onClose}
          />
        )}

        {/* Modal / Page Container (Theme-aware DaisyUI surface) */}
        <motion.div
          initial={{ scale: asPage ? 1 : 0.94, opacity: 0, y: asPage ? 8 : 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.94, opacity: 0, y: 16 }}
          transition={{ type: "spring", stiffness: 350, damping: 28 }}
          role={asPage ? "region" : "dialog"}
          aria-modal={!asPage}
          className={
            asPage
              ? "relative w-full max-w-6xl xl:max-w-7xl min-h-[calc(100vh-7rem)] max-h-[calc(100vh-6.5rem)] rounded-3xl bg-base-100 text-base-content border border-base-300 shadow-xl flex flex-col overflow-hidden"
              : "relative w-[94vw] max-w-6xl xl:max-w-7xl h-[92vh] max-h-[890px] rounded-3xl bg-base-100 text-base-content border border-base-300 shadow-2xl flex flex-col overflow-hidden"
          }
        >
          {/* Header Bar */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-3.5 border-b border-base-300/80 bg-base-100/95 backdrop-blur-sm shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-amber-500/20 shrink-0">
                <Gift className="size-5 sm:size-5.5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-base sm:text-lg leading-tight flex items-center gap-1.5 text-base-content">
                  Gift Marketplace
                  <Sparkles className="size-4 text-amber-500" />
                </h3>
                <div className="flex items-center gap-2 text-xs text-base-content/60 truncate mt-0.5">
                  <span className="hidden sm:inline">Make someone's day special.</span>
                  <span className="hidden sm:inline text-base-content/30">•</span>
                  <div className="inline-flex items-center gap-1.5 text-base-content/80">
                    <span>Sending to:</span>
                    {effectiveRecipientAvatar ? (
                      <img
                        src={effectiveRecipientAvatar}
                        alt={effectiveRecipientName}
                        className="size-4 rounded-full object-cover inline-block border border-base-300"
                      />
                    ) : (
                      <div className="size-4 rounded-full bg-primary/20 border border-primary/40 text-[9px] flex items-center justify-center font-bold text-primary">
                        {effectiveRecipientName?.charAt(0) || "U"}
                      </div>
                    )}
                    <span className="font-bold text-base-content">
                      {effectiveRecipientName}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Wallet Balance Pill & Daily Bonus */}
            <div className="flex items-center gap-2">
              <div
                onClick={() => setActiveTab("wallet")}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 transition-colors cursor-pointer text-xs font-black text-amber-500 shadow-xs"
                title="Click to view wallet & transactions"
              >
                <Coins className="size-4 text-amber-500" />
                <span>
                  {walletLoading && currentBalance === null
                    ? "Loading..."
                    : currentBalance === null
                      ? "Wallet unavailable"
                      : `${currentBalance.toLocaleString()} ${wallet?.currency || "Coins"}`}
                </span>
              </div>

              {wallet?.canClaimDailyBonus && (
                <button
                  type="button"
                  onClick={claimDailyBonus}
                  className="hidden sm:inline-flex btn btn-xs rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black gap-1 border-0 shadow-md shadow-amber-500/20 hover:scale-105 transition-transform"
                  title="Claim free daily bonus coins"
                >
                  <Sparkles className="size-3" />
                  +100 Daily
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-base-content/60 hover:text-base-content hover:bg-base-200 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="size-5" />
              </button>
            </div>
          </div>

          {/* 5 Navigation Sub-Tabs */}
          <div className="flex items-center gap-1.5 px-4 py-2 border-b border-base-300/80 bg-base-200/50 text-xs font-semibold overflow-x-auto no-scrollbar shrink-0">
            {[
              {
                id: "store",
                label: `Store (${sourceItems.length})`,
                icon: Gift,
              },
              {
                id: "favorites",
                label: `Favorites ${favorites.length > 0 ? `(${favorites.length})` : ""}`,
                icon: Heart,
              },
              { id: "wallet", label: "My Wallet", icon: WalletIcon },
              { id: "sent", label: "Sent", icon: Send },
              { id: "received", label: "Received", icon: History },
            ].map((tab) => {
              const IconComp = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? "bg-primary text-primary-content font-bold shadow-xs border border-primary"
                      : "text-base-content/70 hover:text-base-content hover:bg-base-200/80 border border-transparent"
                  }`}
                >
                  <IconComp
                    className={`size-3.5 ${
                      tab.id === "favorites"
                        ? "fill-rose-500 text-rose-500"
                        : ""
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: STORE MARKETPLACE */}
          {activeTab === "store" && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* Search & Comprehensive Filter Controls */}
              <div className="px-4 py-2.5 border-b border-base-300/80 bg-base-200/30 space-y-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Search Bar */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-base-content/40" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search 600+ gifts by name, category, mood..."
                      className="w-full pl-9 pr-7 py-1.5 rounded-xl text-xs bg-base-100 border border-base-300 text-base-content placeholder:text-base-content/40 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-base-content/40 hover:text-base-content"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Feature Filter Chips */}
                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs">
                    {[
                      { id: "all", label: "All" },
                      { id: "trending", label: "Trending", icon: Flame },
                      { id: "popular", label: "Popular", icon: Star },
                      { id: "premium", label: "Premium", icon: Crown },
                      { id: "limited", label: "Limited Edition", icon: Gem },
                      { id: "animated", label: "Animated", icon: Sparkles },
                    ].map((chip) => {
                      const IconComp = chip.icon;
                      const isSelected = filterType === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setFilterType(chip.id)}
                          className={`px-2.5 py-1 rounded-lg font-medium whitespace-nowrap transition-all flex items-center gap-1 text-xs cursor-pointer ${
                            isSelected
                              ? "bg-primary text-primary-content font-bold shadow-xs border border-primary"
                              : "bg-base-100 hover:bg-base-200 text-base-content/70 border border-base-300 hover:text-base-content"
                          }`}
                        >
                          {IconComp && <IconComp className="size-3" />}
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Second Row: Rarity, Price Range, Sort & Live Count */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Rarity Selector */}
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-medium text-base-content/60">
                        Rarity:
                      </span>
                      <select
                        value={rarityFilter}
                        onChange={(e) => setRarityFilter(e.target.value)}
                        className="py-1 px-2 rounded-lg bg-base-100 border border-base-300 text-base-content text-xs focus:outline-none focus:border-primary"
                      >
                        <option value="all">All Rarities</option>
                        <option value="common">Common</option>
                        <option value="rare">Rare</option>
                        <option value="epic">Epic</option>
                        <option value="legendary">Legendary</option>
                        <option value="mythic">Mythic</option>
                      </select>
                    </div>

                    {/* Price Range */}
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-medium text-base-content/60">
                        Coins:
                      </span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Min"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                        className="w-14 py-1 px-1.5 rounded-lg bg-base-100 border border-base-300 text-base-content text-xs focus:outline-none focus:border-primary text-center"
                      />
                      <span className="text-base-content/40">-</span>
                      <input
                        type="number"
                        min="0"
                        placeholder="Max"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        className="w-14 py-1 px-1.5 rounded-lg bg-base-100 border border-base-300 text-base-content text-xs focus:outline-none focus:border-primary text-center"
                      />
                    </div>

                    {/* Sort Dropdown */}
                    <select
                      value={sortOption}
                      onChange={(e) => setSortOption(e.target.value)}
                      className="py-1 px-2 rounded-lg bg-base-100 border border-base-300 text-base-content text-xs font-semibold focus:outline-none focus:border-primary"
                    >
                      <option value="default">Default Order</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                      <option value="popular">Most Popular</option>
                      <option value="trending">Trending</option>
                      <option value="newest">Newest</option>
                    </select>

                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                        title="Reset all search & filter options"
                      >
                        <RotateCcw className="size-3" />
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Total Count Indicator */}
                  <div className="text-[11px] text-base-content/60 font-medium">
                    Showing{" "}
                    <span className="font-bold text-base-content">
                      {filteredGifts.length}
                    </span>{" "}
                    of{" "}
                    <span className="font-bold text-base-content">
                      {totalGifts || sourceItems.length}
                    </span>{" "}
                    gifts
                  </div>
                </div>
              </div>

              {/* Categories Horizontal Slider */}
              <div className="flex items-center gap-1.5 px-4 py-2 overflow-x-auto border-b border-base-300/80 no-scrollbar bg-base-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveCategory("All")}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-150 cursor-pointer ${
                    activeCategory === "All"
                      ? "bg-primary text-primary-content font-black shadow-xs"
                      : "bg-base-200/80 hover:bg-base-200 text-base-content/70 hover:text-base-content border border-base-300/60"
                  }`}
                >
                  🌟 All Gifts ({sourceItems.length})
                </button>

                {sourceCategories.map((cat) => {
                  const isSelected = activeCategory === cat.name;
                  const catTheme = getCategoryTheme(cat.name);
                  const count = categoryCounts[cat.name] || cat.count || 0;

                  return (
                    <button
                      key={cat.id || cat.name}
                      type="button"
                      onClick={() => setActiveCategory(cat.name)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all duration-150 flex items-center gap-1.5 cursor-pointer ${
                        isSelected
                          ? "bg-primary text-primary-content font-black shadow-xs"
                          : "bg-base-200/80 hover:bg-base-200 text-base-content/70 hover:text-base-content border border-base-300/60"
                      }`}
                    >
                      <span>{cat.icon || catTheme.icon || "🎁"}</span>
                      <span>{cat.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                          isSelected
                            ? "bg-primary-content/20 text-primary-content font-black"
                            : "bg-base-300 text-base-content/70"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Gifts Grid Container (5 cols desktop, 4 cols tablet, 2 cols mobile) */}
              <div className="flex-1 overflow-y-auto p-3 sm:p-4 min-h-[240px] bg-base-100">
                {loading && sourceItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-52 gap-3">
                    <span className="loading loading-spinner loading-md text-primary" />
                    <span className="text-xs text-base-content/60 font-medium">
                      Loading gift catalog...
                    </span>
                  </div>
                ) : catalogError && sourceItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-52 text-center p-6 text-base-content/70 gap-2">
                    <AlertCircle className="size-9 text-error" />
                    <p className="text-sm font-semibold text-base-content">
                      Unable to load gift catalog
                    </p>
                    <p className="text-xs text-base-content/60">{catalogError}</p>
                    <button
                      type="button"
                      onClick={() => void fetchCatalog()}
                      className="btn btn-primary btn-xs rounded-xl mt-1 font-bold gap-1"
                    >
                      <RotateCcw className="size-3" />
                      Retry
                    </button>
                  </div>
                ) : filteredGifts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-52 text-center p-6 text-base-content/60">
                    <Gift className="size-10 mb-2 opacity-40 text-primary" />
                    <p className="text-sm font-semibold text-base-content">
                      No gifts match your filters
                    </p>
                    <p className="text-xs mt-1">
                      Try resetting filters to browse available gifts.
                    </p>
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="btn btn-primary btn-xs rounded-xl mt-3 font-bold"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-3.5">
                    {filteredGifts.map((gift) => {
                      const isSelected =
                        (selectedGift?.id ||
                          selectedGift?._id ||
                          selectedGift?.slug) ===
                        (gift.id || gift._id || gift.slug);
                      const isFavorited =
                        favoriteIds.has(String(gift.id || gift._id)) ||
                        favoriteIds.has(gift.slug) ||
                        gift.isFavorited;
                      const rarityTheme = getRarityTheme(gift.rarity);

                      return (
                        <motion.button
                          key={gift.id || gift.slug}
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => setSelectedGift(gift)}
                          className={`group relative flex flex-col justify-between p-3 rounded-2xl border transition-all duration-200 text-center cursor-pointer ${
                            isSelected
                              ? "ring-2 ring-primary border-primary bg-primary/10 shadow-md shadow-primary/15 scale-[1.02]"
                              : "border-base-300/80 hover:border-primary/40 bg-base-200/40 hover:bg-base-200/90 text-base-content shadow-xs"
                          }`}
                        >
                          {/* Card Top: Rarity Badge, Animated Badge & Favorite Heart */}
                          <div className="w-full flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1">
                              <span
                                className={`text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded border ${rarityTheme.badgeBorder} ${rarityTheme.badgeText} ${rarityTheme.badgeBg}`}
                              >
                                {gift.rarity || "COMMON"}
                              </span>
                              {gift.isAnimated && (
                                <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-500 border border-amber-500/30 font-bold flex items-center gap-0.5">
                                  <Sparkles className="size-2.5" />
                                </span>
                              )}
                            </div>

                            {/* Heart Favorite Toggle Button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(gift);
                              }}
                              className="p-1 rounded-full hover:bg-base-300/70 transition-colors"
                              title={
                                isFavorited
                                  ? "Remove from favorites"
                                  : "Add to favorites"
                              }
                            >
                              <Heart
                                className={`size-3.5 transition-transform group-hover:scale-110 ${
                                  isFavorited
                                    ? "fill-rose-500 text-rose-500"
                                    : "text-base-content/40 hover:text-rose-500"
                                }`}
                              />
                            </button>
                          </div>

                          {/* Dedicated Artwork Container */}
                          <div className="h-28 sm:h-32 w-full flex items-center justify-center p-2 rounded-xl bg-base-100 border border-base-300/50 relative my-1">
                            <GiftArtwork
                              gift={gift}
                              className="w-full h-full"
                              imgClassName="max-h-full max-w-full object-contain filter drop-shadow-[0_6px_12px_rgba(0,0,0,0.25)] group-hover:scale-110 transition-transform duration-300"
                              fallbackSize="text-5xl"
                            />
                          </div>

                          {/* Gift Name */}
                          <span className="mt-1 text-xs sm:text-sm font-bold text-base-content group-hover:text-primary transition-colors truncate w-full text-center">
                            {gift.name}
                          </span>

                          {/* Coin Price Badge */}
                          <div className="mt-1.5 inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-black text-amber-500 shadow-xs mx-auto">
                            <Coins className="size-3 text-amber-500" />
                            <span>{gift.coinPrice}</span>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                )}

                {/* Load More Button for Server-side Pagination */}
                {hasMore && !loading && (
                  <div className="flex justify-center pt-5 pb-3">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => loadMoreCatalog()}
                      className="btn btn-outline btn-sm rounded-2xl gap-2 font-bold px-6 border-base-300 text-base-content hover:bg-base-200"
                    >
                      {loadingMore ? (
                        <>
                          <span className="loading loading-spinner loading-xs" />
                          Loading more gifts...
                        </>
                      ) : (
                        <>
                          <Gift className="size-4 text-primary" />
                          Load More Gifts
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Selected Gift Summary & Note Composer Panel (Sticky Bottom) */}
              {selectedGift && (
                <div className="p-3 sm:p-4 border-t border-base-300/80 bg-base-100/95 backdrop-blur-md space-y-2.5 shrink-0">
                  <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                    {/* Left: Thumbnail & Gift Details */}
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-base-200 border border-base-300 flex items-center justify-center p-1.5 shadow-xs shrink-0 overflow-hidden">
                        <GiftArtwork
                          gift={selectedGift}
                          className="w-full h-full"
                          imgClassName={`w-full h-full object-contain ${
                            isPreviewAnimating ? "animate-bounce" : ""
                          }`}
                          fallbackSize="text-3xl"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm sm:text-base text-base-content truncate">
                            {selectedGift.name}
                          </span>
                          <span
                            className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${selectedCategoryTheme.border} ${selectedCategoryTheme.text} bg-base-200/60`}
                          >
                            {selectedGift.category}
                          </span>
                          <span
                            className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${selectedRarityTheme.badgeBorder} ${selectedRarityTheme.badgeText} ${selectedRarityTheme.badgeBg}`}
                          >
                            {selectedGift.rarity || "COMMON"}
                          </span>
                          <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-500 border border-amber-500/30 flex items-center gap-1">
                            <Coins className="size-3 text-amber-500" />
                            {targetGiftPrice} Coins
                          </span>

                          {/* Preview Animation Toggle */}
                          <button
                            type="button"
                            onClick={() =>
                              setIsPreviewAnimating(!isPreviewAnimating)
                            }
                            className={`btn btn-xs rounded-lg gap-1 font-semibold text-[10px] ${
                              isPreviewAnimating
                                ? "bg-amber-500/20 text-amber-500 border border-amber-500/40"
                                : "bg-base-200 text-base-content/80 border border-base-300 hover:bg-base-300"
                            }`}
                            title="Toggle animation preview"
                          >
                            {isPreviewAnimating ? (
                              <EyeOff className="size-3" />
                            ) : (
                              <Eye className="size-3" />
                            )}
                            {isPreviewAnimating
                              ? "Stop Preview"
                              : "Preview Animation"}
                          </button>

                          {/* Full Detail Modal Toggle */}
                          <button
                            type="button"
                            onClick={() => setShowPreviewModal(true)}
                            className="btn btn-xs rounded-lg bg-primary/10 text-primary border border-primary/30 font-semibold text-[10px] hover:bg-primary/20"
                          >
                            Enlarge
                          </button>

                          {/* Admin Price Edit */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setIsAdminEditingPrice(!isAdminEditingPrice)
                              }
                              className="btn btn-ghost btn-xs text-amber-500 gap-1 font-semibold text-[10px]"
                              title="Admin: modify gift coin price live"
                            >
                              <Edit3 className="size-3" />
                              Admin Edit
                            </button>
                          )}
                        </div>

                        {/* Admin inline price editor */}
                        {isAdmin && isAdminEditingPrice && (
                          <div className="flex items-center gap-1.5 mt-1.5">
                            <span className="text-[10px] font-bold text-amber-500">
                              New Price:
                            </span>
                            <input
                              type="number"
                              min="0"
                              value={adminPriceInput}
                              onChange={(e) =>
                                setAdminPriceInput(e.target.value)
                              }
                              className="w-20 px-2 py-0.5 rounded bg-base-100 border border-base-300 text-xs text-base-content"
                            />
                            <button
                              type="button"
                              onClick={handleAdminSavePrice}
                              className="btn btn-xs btn-primary rounded font-bold"
                            >
                              Save
                            </button>
                          </div>
                        )}

                        <p className="text-xs text-base-content/60 truncate mt-0.5">
                          {selectedGift.description ||
                            "A wonderful token of celebration."}
                        </p>
                      </div>
                    </div>

                    {/* Right: Balance After & Send Action */}
                    <div className="flex items-center justify-between md:justify-end gap-3 shrink-0">
                      <div className="text-left md:text-right">
                        <div className="text-[10px] text-base-content/60 font-medium">
                          Balance after:
                        </div>
                        <div
                          className={`text-xs font-bold ${
                            currentBalance === null
                              ? "text-base-content/60"
                              : hasEnoughCoins
                                ? "text-emerald-500"
                                : "text-rose-500"
                          }`}
                        >
                          {currentBalance === null
                            ? walletLoading
                              ? "Checking balance..."
                              : "Balance unavailable"
                            : hasEnoughCoins
                              ? `${(currentBalance - targetGiftPrice).toLocaleString()} Coins`
                              : "Insufficient Coins"}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={onClose}
                          className="btn btn-ghost btn-xs sm:btn-sm rounded-xl text-xs text-base-content/60 hover:text-base-content"
                        >
                          {asPage ? "Back to Chats" : "Cancel"}
                        </button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          disabled={sending || !hasEnoughCoins || !hasTarget}
                          onClick={() => setShowConfirmModal(true)}
                          className={`btn btn-primary btn-xs sm:btn-sm rounded-xl px-5 text-xs font-bold text-primary-content gap-1.5 shadow-md shadow-primary/25 cursor-pointer ${
                            !hasEnoughCoins || !hasTarget ? "btn-disabled opacity-50" : ""
                          }`}
                        >
                          {sending ? (
                            <span className="loading loading-spinner loading-xs" />
                          ) : (
                            <>
                              <Send className="size-3.5" />
                              Send Gift ({targetGiftPrice} 🪙)
                            </>
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </div>

                  {needsRecipientPicker && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <label
                        htmlFor="gift-recipient-select"
                        className="text-[11px] font-semibold text-base-content/75 shrink-0"
                      >
                        Send to Contact:
                      </label>
                      <select
                        id="gift-recipient-select"
                        value={chosenRecipientId}
                        onChange={(e) => setChosenRecipientId(e.target.value)}
                        className="select select-bordered select-xs sm:select-sm flex-1 bg-base-200/70 text-xs"
                      >
                        <option value="">
                          {availableContacts.length
                            ? "Select a contact to send this gift..."
                            : "No contacts available"}
                        </option>
                        {availableContacts.map((c) => {
                          const cid = String(c._id || c.id);
                          return (
                            <option key={cid} value={cid}>
                              {c.fullName || c.username || "User"}
                              {c.username ? ` (@${c.username})` : ""}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}

                  {/* Center: Optional Personal Greeting Input */}
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={160}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && hasEnoughCoins && hasTarget) {
                          e.preventDefault();
                          setShowConfirmModal(true);
                        }
                      }}
                      placeholder={`Add a warm personal greeting or note to ${effectiveRecipientName} (optional)...`}
                      className="w-full px-3.5 py-1.5 sm:py-2 rounded-xl text-xs bg-base-200/60 border border-base-300/80 text-base-content placeholder:text-base-content/40 focus:bg-base-100 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 pr-14"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-base-content/40 font-mono">
                      {note.length}/160
                    </span>
                  </div>

                  {currentBalance !== null && !hasEnoughCoins && (
                    <div className="text-xs text-rose-500 font-medium flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <AlertCircle className="size-4 shrink-0" />
                        <span>
                          You need {targetGiftPrice - currentBalance} more coins
                          to send this gift.
                        </span>
                      </div>
                      {wallet?.canClaimDailyBonus && (
                        <button
                          type="button"
                          onClick={claimDailyBonus}
                          disabled={claimingBonus}
                          className="btn btn-xs rounded-lg bg-amber-500 text-slate-950 font-bold ml-2"
                        >
                          {claimingBonus ? "Claiming..." : "Claim +100 Bonus"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FAVORITES */}
          {activeTab === "favorites" && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-base-100">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-base-content flex items-center gap-1.5">
                  <Heart className="size-4 fill-rose-500 text-rose-500" />
                  Your Favorited Gifts ({favorites.length})
                </h4>
                <span className="text-xs text-base-content/60">
                  Tap any gift to select and send
                </span>
              </div>

              {favorites.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-12 text-center text-xs text-base-content/60 border border-base-300 rounded-3xl bg-base-200/40 gap-2">
                  <Heart className="size-12 text-rose-500/40" />
                  <p className="text-sm font-bold text-base-content">
                    No favorites yet
                  </p>
                  <p>
                    Tap the heart icon on any gift in the store to save it here
                    for fast gifting!
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("store")}
                    className="btn btn-primary btn-xs rounded-xl mt-3 font-bold"
                  >
                    Browse Gifts Store
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                  {favorites.map((gift) => {
                    const isSelected =
                      (selectedGift?.id ||
                        selectedGift?._id ||
                        selectedGift?.slug) ===
                      (gift.id || gift._id || gift.slug);
                    return (
                      <div
                        key={gift.id || gift.slug}
                        onClick={() => setSelectedGift(gift)}
                        className={`group relative flex flex-col justify-between p-3 rounded-2xl border cursor-pointer transition-all ${
                          isSelected
                            ? "ring-2 ring-primary border-primary bg-primary/10 shadow-md"
                            : "border-base-300/80 hover:border-primary/40 bg-base-200/40 hover:bg-base-200/90"
                        }`}
                      >
                        <div className="w-full flex justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavorite(gift);
                            }}
                            className="p-1 rounded-full hover:bg-base-300 transition-colors"
                            title="Remove from favorites"
                          >
                            <Heart className="size-3.5 fill-rose-500 text-rose-500" />
                          </button>
                        </div>

                        <div className="h-28 sm:h-32 w-full flex items-center justify-center my-1 bg-base-100 rounded-xl border border-base-300/50">
                          <GiftArtwork
                            gift={gift}
                            className="w-full h-full"
                            imgClassName="max-h-full max-w-full object-contain filter drop-shadow-md group-hover:scale-110 transition-transform"
                          />
                        </div>

                        <span className="text-xs font-bold text-base-content truncate w-full text-center">
                          {gift.name}
                        </span>

                        <div className="mt-1.5 inline-flex items-center justify-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[11px] font-black text-amber-500 mx-auto">
                          <Coins className="size-3 text-amber-500" />
                          <span>{gift.coinPrice}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MY WALLET & TRANSACTIONS */}
          {activeTab === "wallet" && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-base-100">
              {walletLoading && !wallet ? (
                <div className="flex flex-col items-center justify-center py-12 gap-2 text-xs text-base-content/60">
                  <span className="loading loading-spinner loading-md text-primary" />
                  <span>Loading wallet balance...</span>
                </div>
              ) : walletError && !wallet ? (
                <div className="p-5 rounded-2xl border border-error/30 bg-error/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-error">
                  <span>{walletError}</span>
                  <button
                    type="button"
                    onClick={() => void fetchWallet()}
                    className="btn btn-xs btn-outline btn-error self-start sm:self-auto"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  {/* Balance Card */}
                  <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-primary/15 border border-amber-500/30 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs uppercase font-black tracking-wider text-amber-500 flex items-center gap-1.5">
                        <Coins className="size-4" />
                        Available Balance ({wallet?.currency || "Coins"})
                      </div>
                      <div className="text-3xl sm:text-4xl font-black text-base-content">
                        {(wallet?.availableBalance ?? wallet?.balance ?? 0).toLocaleString()}{" "}
                        <span className="text-lg font-bold text-amber-500/80">
                          {wallet?.currency || "Coins"}
                        </span>
                      </div>
                      <div className="text-xs text-base-content/70 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Total Credits: {(wallet?.totalCredits ?? wallet?.totalReceived ?? 0).toLocaleString()}</span>
                        <span>•</span>
                        <span>Total Debits: {(wallet?.totalDebits ?? wallet?.totalSpent ?? 0).toLocaleString()}</span>
                        <span>•</span>
                        <span>Gift Credits: {(wallet?.totalReceived ?? 0).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={claimDailyBonus}
                        disabled={!wallet?.canClaimDailyBonus || claimingBonus}
                        className={`btn btn-warning btn-sm rounded-2xl font-bold shadow-md gap-1.5 ${
                          !wallet?.canClaimDailyBonus || claimingBonus
                            ? "btn-disabled opacity-60"
                            : ""
                        }`}
                      >
                        <Sparkles className="size-4" />
                        {claimingBonus
                          ? "Claiming..."
                          : wallet?.canClaimDailyBonus
                            ? "Claim +100 Free Daily Coins"
                            : "Daily Bonus Claimed"}
                      </button>
                      {!wallet?.canClaimDailyBonus &&
                        wallet?.nextClaimAvailableAt && (
                          <span className="text-[10px] text-base-content/55 text-center">
                            Next claim: {new Date(wallet.nextClaimAvailableAt).toLocaleString()}
                          </span>
                        )}
                    </div>
                  </div>

                  {/* Honest Recharge Status Card */}
                  <div className="rounded-2xl border border-base-300 bg-base-200/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-semibold text-base-content">
                        Paid Coin Recharge Not Enabled
                      </p>
                      <p className="text-base-content/60">
                        Paid payment orders are not integrated yet. Earn Coins via the Daily Bonus, received gifts, and verified admin credits.
                      </p>
                    </div>
                    <span className="badge badge-outline badge-xs shrink-0">
                      Coins Only
                    </span>
                  </div>
                </>
              )}

              {/* Transactions History Header & Filters */}
              <div className="pt-2 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-base-content flex items-center gap-1.5">
                    <History className="size-4 text-primary" />
                    Transactions
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: "all", label: "All" },
                      { id: "credits", label: "Credits" },
                      { id: "debits", label: "Debits" },
                      { id: "gift_sent", label: "Purchases" },
                      { id: "bonus", label: "Bonuses" },
                      { id: "refund", label: "Refunds" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTxFilter(opt.id);
                          void fetchTransactions({ page: 1, type: opt.id });
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                          txFilter === opt.id
                            ? "bg-primary text-primary-content"
                            : "bg-base-200 text-base-content/70 hover:bg-base-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {transactionsLoading && transactions.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-base-content/60">
                    <span className="loading loading-spinner loading-sm text-primary" />
                    <span>Loading transactions...</span>
                  </div>
                ) : transactionsError && transactions.length === 0 ? (
                  <div className="p-4 rounded-2xl border border-error/30 bg-error/10 flex items-center justify-between gap-3 text-xs text-error">
                    <span>{transactionsError}</span>
                    <button
                      type="button"
                      onClick={() => void fetchTransactions({ page: 1, type: txFilter })}
                      className="btn btn-xs btn-outline btn-error"
                    >
                      Retry
                    </button>
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-base-content/60 border border-base-300 rounded-2xl bg-base-200/40">
                    No transactions found for this filter.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {transactions.map((t) => {
                      const isCredit = ["gift_received", "bonus", "admin_credit", "refund"].includes(t.type);
                      const statusTone =
                        t.status === "failed"
                          ? "badge-error"
                          : t.status === "pending"
                            ? "badge-warning"
                            : t.status === "refunded"
                              ? "badge-info"
                              : "badge-success";
                      return (
                        <button
                          key={t.id || t._id}
                          type="button"
                          onClick={() => setSelectedTxDetail(t)}
                          className="w-full text-left flex items-center justify-between p-3.5 rounded-2xl border border-base-300 bg-base-200/50 hover:bg-base-200 text-xs text-base-content transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-2xl shrink-0">{t.giftIcon || "🪙"}</span>
                            <div className="min-w-0">
                              <div className="font-bold text-base-content capitalize flex items-center gap-2 flex-wrap">
                                <span className="truncate">
                                  {t.giftName || t.type?.replace(/_/g, " ")}
                                </span>
                                <span className={`badge badge-xs ${statusTone}`}>
                                  {t.status || "completed"}
                                </span>
                              </div>
                              <div className="text-[10px] text-base-content/60 truncate">
                                {new Date(t.createdAt).toLocaleString()}
                                {t.reference ? ` · ${t.reference}` : ""}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 ml-2">
                            <span
                              className={`font-black text-sm ${
                                isCredit ? "text-emerald-500" : "text-rose-500"
                              }`}
                            >
                              {isCredit ? `+${t.amount}` : `-${t.amount}`} 🪙
                            </span>
                            <div className="text-[10px] text-base-content/55">
                              Bal: {t.balanceAfter}
                            </div>
                          </div>
                        </button>
                      );
                    })}

                    {txHasMore && (
                      <div className="pt-2 text-center">
                        <button
                          type="button"
                          disabled={transactionsLoadingMore}
                          onClick={() =>
                            void fetchTransactions({
                              page: txPage + 1,
                              append: true,
                              type: txFilter,
                            })
                          }
                          className="btn btn-sm btn-ghost border border-base-300 rounded-xl text-xs"
                        >
                          {transactionsLoadingMore ? "Loading..." : "Load More Transactions"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SENT GIFTS HISTORY */}
          {activeTab === "sent" && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-base-100">
              <h4 className="text-sm font-bold text-base-content mb-3.5 flex items-center gap-1.5">
                <Send className="size-4 text-primary" />
                Gifts You Have Sent
              </h4>
              {historyLoading && sentHistory.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-base-content/60">
                  <span className="loading loading-spinner loading-sm text-primary" />
                  <span>Loading sent gifts...</span>
                </div>
              ) : historyError && sentHistory.length === 0 ? (
                <div className="p-4 rounded-2xl border border-error/30 bg-error/10 flex items-center justify-between gap-3 text-xs text-error">
                  <span>{historyError}</span>
                  <button
                    type="button"
                    onClick={() => void fetchSentHistory({ page: 1 })}
                    className="btn btn-xs btn-outline btn-error"
                  >
                    Retry
                  </button>
                </div>
              ) : sentHistory.length === 0 ? (
                <div className="p-10 text-center text-xs text-base-content/60 border border-base-300 rounded-2xl bg-base-200/40">
                  You haven&apos;t sent any gifts yet. Browse the store to send your
                  first gift!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sentHistory.map((item) => (
                    <div
                      key={item.id || item._id}
                      className="p-3.5 rounded-2xl border border-base-300 bg-base-200/50 flex items-center gap-3 text-xs"
                    >
                      <div className="w-14 h-14 rounded-xl bg-base-100 border border-base-300 flex items-center justify-center p-1 shrink-0">
                        <GiftArtwork
                          gift={item.gift}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-contain"
                          fallbackSize="text-2xl"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-base-content truncate">
                          {item.gift?.name || "Gift"}
                        </div>
                        <div className="text-[11px] text-base-content/60">
                          Sent to:{" "}
                          <span className="font-semibold text-base-content">
                            {item.recipient?.fullName || "Friend"}
                          </span>
                        </div>
                        {item.personalMessage && (
                          <div className="text-[10px] italic text-base-content/60 truncate mt-0.5">
                            "{item.personalMessage}"
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: RECEIVED GIFTS HISTORY */}
          {activeTab === "received" && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-base-100">
              <h4 className="text-sm font-bold text-base-content mb-3.5 flex items-center gap-1.5">
                <Gift className="size-4 text-primary" />
                Gifts You Have Received
              </h4>
              {historyLoading && receivedHistory.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-base-content/60">
                  <span className="loading loading-spinner loading-sm text-primary" />
                  <span>Loading received gifts...</span>
                </div>
              ) : historyError && receivedHistory.length === 0 ? (
                <div className="p-4 rounded-2xl border border-error/30 bg-error/10 flex items-center justify-between gap-3 text-xs text-error">
                  <span>{historyError}</span>
                  <button
                    type="button"
                    onClick={() => void fetchReceivedHistory({ page: 1 })}
                    className="btn btn-xs btn-outline btn-error"
                  >
                    Retry
                  </button>
                </div>
              ) : receivedHistory.length === 0 ? (
                <div className="p-10 text-center text-xs text-base-content/60 border border-base-300 rounded-2xl bg-base-200/40">
                  No gifts received yet. Your friends can surprise you with
                  gifts from the store!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {receivedHistory.map((item) => (
                    <div
                      key={item.id || item._id}
                      className="p-3.5 rounded-2xl border border-base-300 bg-base-200/50 flex items-center gap-3 text-xs"
                    >
                      <div className="w-14 h-14 rounded-xl bg-base-100 border border-base-300 flex items-center justify-center p-1 shrink-0">
                        <GiftArtwork
                          gift={item.gift}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-contain"
                          fallbackSize="text-2xl"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-base-content truncate">
                          {item.gift?.name || "Gift"}
                        </div>
                        <div className="text-[11px] text-base-content/60">
                          From:{" "}
                          <span className="font-semibold text-base-content">
                            {item.sender?.fullName || "A Friend"}
                          </span>
                        </div>
                        {item.personalMessage && (
                          <div className="text-[10px] italic text-base-content/60 truncate mt-0.5">
                            "{item.personalMessage}"
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Dedicated Gift Preview Modal Drawer */}
        {showPreviewModal && selectedGift && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/60 dark:bg-black/75 backdrop-blur-sm"
              onClick={() => setShowPreviewModal(false)}
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative z-10 w-full max-w-sm rounded-3xl bg-base-100 border border-base-300 p-6 shadow-2xl text-center flex flex-col items-center text-base-content"
            >
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-base-200 text-base-content/60 hover:text-base-content transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>

              <div className="w-44 h-44 rounded-3xl bg-base-200 border border-base-300 p-4 flex items-center justify-center relative overflow-hidden my-2 shadow-inner">
                <GiftArtwork
                  gift={selectedGift}
                  className="w-full h-full"
                  imgClassName="w-full h-full object-contain animate-bounce"
                  fallbackSize="text-7xl"
                />
              </div>

              <h3 className="text-xl font-black text-base-content mt-2">
                {selectedGift.name}
              </h3>

              <div className="flex items-center gap-2 mt-1.5">
                <span
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${selectedCategoryTheme.border} ${selectedCategoryTheme.text} bg-base-200/60`}
                >
                  {selectedGift.category}
                </span>
                <span
                  className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full border ${selectedRarityTheme.badgeBorder} ${selectedRarityTheme.badgeText} ${selectedRarityTheme.badgeBg}`}
                >
                  {selectedGift.rarity || "COMMON"}
                </span>
              </div>

              <p className="text-xs text-base-content/60 mt-2 px-2">
                {selectedGift.description ||
                  "A wonderful token of celebration."}
              </p>

              <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-500 font-black text-sm">
                <Coins className="size-4" />
                <span>{selectedGift.coinPrice} Coins</span>
              </div>

              <div className="mt-5 w-full flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreviewModal(false)}
                  className="btn btn-sm btn-ghost flex-1 rounded-xl text-base-content/70 hover:bg-base-200"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={!hasEnoughCoins || !hasTarget || sending}
                  onClick={() => {
                    setShowPreviewModal(false);
                    setShowConfirmModal(true);
                  }}
                  className="btn btn-sm btn-primary flex-1 rounded-xl font-bold gap-1 shadow-md text-primary-content"
                >
                  <Send className="size-3.5" />
                  Send Now
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Purchase Confirmation Modal */}
        {showConfirmModal && selectedGift && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => !sending && setShowConfirmModal(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-sm rounded-3xl bg-base-100 border border-base-300 p-6 shadow-2xl space-y-4 text-base-content"
            >
              <div className="flex items-center gap-3">
                <div className="size-14 rounded-2xl bg-base-200 border border-base-300 flex items-center justify-center p-2 shrink-0">
                  <GiftArtwork
                    gift={selectedGift}
                    className="w-full h-full"
                    imgClassName="max-h-full max-w-full object-contain"
                    fallbackSize="text-3xl"
                  />
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-base truncate">Confirm Gift Send</h4>
                  <p className="text-xs text-base-content/65 truncate">
                    {selectedGift.name} to {effectiveRecipientName}
                  </p>
                </div>
              </div>
              <dl className="space-y-1.5 text-xs border-y border-base-200 py-3">
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Gift Price</dt>
                  <dd className="font-bold text-amber-500">{targetGiftPrice} Coins</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Current Balance</dt>
                  <dd className="font-semibold">{currentBalance ?? "—"} Coins</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Balance After</dt>
                  <dd className="font-bold text-emerald-500">
                    {currentBalance !== null
                      ? `${Math.max(0, currentBalance - targetGiftPrice)} Coins`
                      : "—"}
                  </dd>
                </div>
              </dl>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setShowConfirmModal(false)}
                  className="btn btn-sm btn-ghost rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={sending || !hasEnoughCoins || !hasTarget}
                  onClick={() => void handleSend()}
                  className="btn btn-sm btn-primary rounded-xl font-bold gap-1.5"
                >
                  {sending ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : (
                    <Send className="size-3.5" />
                  )}
                  {sending ? "Sending..." : "Confirm & Send"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Transaction Detail Modal */}
        {selectedTxDetail && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setSelectedTxDetail(null)}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="relative z-10 w-full max-w-sm rounded-3xl bg-base-100 border border-base-300 p-6 shadow-2xl space-y-4 text-base-content"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-base capitalize">
                    {selectedTxDetail.giftName || selectedTxDetail.type?.replace(/_/g, " ")}
                  </h4>
                  <p className="text-xs text-base-content/60">
                    {selectedTxDetail.reference || selectedTxDetail.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTxDetail(null)}
                  className="btn btn-ghost btn-xs btn-circle"
                >
                  <X className="size-4" />
                </button>
              </div>
              <dl className="space-y-2 text-xs border-y border-base-200 py-3">
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Status</dt>
                  <dd className="font-semibold capitalize">{selectedTxDetail.status || "completed"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Amount</dt>
                  <dd className="font-bold">{selectedTxDetail.amount} Coins</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Balance After</dt>
                  <dd className="font-semibold">{selectedTxDetail.balanceAfter} Coins</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-base-content/60">Date</dt>
                  <dd className="font-medium">
                    {new Date(selectedTxDetail.createdAt).toLocaleString()}
                  </dd>
                </div>
                {selectedTxDetail.sender?.fullName && (
                  <div className="flex justify-between">
                    <dt className="text-base-content/60">Sender</dt>
                    <dd className="font-medium">{selectedTxDetail.sender.fullName}</dd>
                  </div>
                )}
                {selectedTxDetail.recipient?.fullName && (
                  <div className="flex justify-between">
                    <dt className="text-base-content/60">Recipient</dt>
                    <dd className="font-medium">{selectedTxDetail.recipient.fullName}</dd>
                  </div>
                )}
                {selectedTxDetail.metadata?.reason && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-base-content/60">Note</dt>
                    <dd className="font-medium text-right">{selectedTxDetail.metadata.reason}</dd>
                  </div>
                )}
              </dl>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedTxDetail(null)}
                  className="btn btn-sm btn-primary rounded-xl"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};

export default GiftMarketplaceModal;
