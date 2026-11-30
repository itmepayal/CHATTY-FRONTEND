import React from "react";
import IllustratedBadge from "../../../components/badges/IllustratedBadge.jsx";

interface BadgeVisualProps {
  badge?: any;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

export const BadgeVisual: React.FC<BadgeVisualProps> = ({
  badge,
  size = "sm",
  className = "",
}) => {
  const isDisabled = badge?.status === "disabled" || badge?.status === "archived";

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${
        isDisabled ? "opacity-65 grayscale-[30%]" : ""
      } ${className}`}
    >
      <IllustratedBadge
        badge={badge}
        slug={badge?.slug || "default"}
        rarity={badge?.rarity || "common"}
        size={size}
        showRibbon={false}
        isLocked={false}
      />
    </div>
  );
};
