import { useEffect } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import GiftMarketplaceModal from "../components/Chat/gift/GiftMarketplaceModal.jsx";
import { useGiftStore } from "../store/useGiftStore.js";

const VALID_TABS = new Set(["store", "wallet", "sent", "received", "favorites"]);

export default function GiftsPage({ defaultTab = "store" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const setActiveTab = useGiftStore((s) => s.setActiveTab);

  const paramTab = searchParams.get("tab");
  const resolvedTab = VALID_TABS.has(paramTab)
    ? paramTab
    : VALID_TABS.has(defaultTab)
      ? defaultTab
      : "store";

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab, setActiveTab]);

  const handleClose = () => {
    if (location.key !== "default") {
      navigate(-1);
    } else {
      navigate("/chat");
    }
  };

  return (
    <GiftMarketplaceModal
      isOpen={true}
      asPage={true}
      onClose={handleClose}
    />
  );
}
