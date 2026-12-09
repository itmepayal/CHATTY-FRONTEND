import { useLocation, useNavigate } from "react-router-dom";
import StickerMarketplaceModal from "../components/stickers/StickerMarketplaceModal.jsx";

export default function StorePage() {
  const navigate = useNavigate();
  const location = useLocation();

  const handleClose = () => {
    if (location.key !== "default") {
      navigate(-1);
    } else {
      navigate("/chat");
    }
  };

  return (
    <StickerMarketplaceModal
      isOpen={true}
      asPage={true}
      onClose={handleClose}
    />
  );
}
