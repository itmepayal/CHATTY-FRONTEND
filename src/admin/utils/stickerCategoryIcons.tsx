import React from "react";
import {
  Briefcase,
  Camera,
  Cat,
  Coffee,
  Crown,
  Flame,
  Gamepad2,
  Gift,
  Globe,
  Hand,
  Heart,
  Moon,
  Music,
  Palette,
  PartyPopper,
  ShieldCheck,
  Smile,
  SmilePlus,
  Sparkles,
  Star,
  Sticker,
  Sun,
  Tent,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";

export interface CategoryIconOption {
  key: string;
  label: string;
  Icon: LucideIcon;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { key: "Flame", label: "Trending / Flame", Icon: Flame },
  { key: "Smile", label: "Reactions / Smile", Icon: Smile },
  { key: "SmilePlus", label: "Expressions", Icon: SmilePlus },
  { key: "Heart", label: "Love / Heart", Icon: Heart },
  { key: "Cat", label: "Animals / Cute", Icon: Cat },
  { key: "Gamepad", label: "Gaming", Icon: Gamepad2 },
  { key: "PartyPopper", label: "Celebration", Icon: PartyPopper },
  { key: "Briefcase", label: "Work / Office", Icon: Briefcase },
  { key: "Sparkles", label: "Effects / Sparkles", Icon: Sparkles },
  { key: "Tent", label: "Outdoors / Events", Icon: Tent },
  { key: "Hand", label: "Gestures", Icon: Hand },
  { key: "Palette", label: "Art / Design", Icon: Palette },
  { key: "Sticker", label: "Stickers", Icon: Sticker },
  { key: "Star", label: "Featured / Star", Icon: Star },
  { key: "Trophy", label: "Awards", Icon: Trophy },
  { key: "Music", label: "Music", Icon: Music },
  { key: "Camera", label: "Media", Icon: Camera },
  { key: "Zap", label: "Energy", Icon: Zap },
  { key: "Crown", label: "Premium", Icon: Crown },
  { key: "Coffee", label: "Chill / Coffee", Icon: Coffee },
  { key: "Gift", label: "Gifts", Icon: Gift },
  { key: "Globe", label: "World", Icon: Globe },
  { key: "Sun", label: "Day", Icon: Sun },
  { key: "Moon", label: "Night", Icon: Moon },
  { key: "ShieldCheck", label: "Verified", Icon: ShieldCheck },
];

const EMOJI_AND_ALIAS_MAP: Record<string, LucideIcon> = {
  "🔥": Flame,
  "😀": Smile,
  "😊": SmilePlus,
  "❤️": Heart,
  "🐱": Cat,
  "🎮": Gamepad2,
  "🎉": PartyPopper,
  "💼": Briefcase,
  "✨": Sparkles,
  "⛺": Tent,
  "👋": Hand,
  "🎨": Palette,
  gamepad2: Gamepad2,
  gaming: Gamepad2,
  trending: Flame,
  reactions: Smile,
  love: Heart,
  animals: Cat,
  celebration: PartyPopper,
  work: Briefcase,
  custom: Sparkles,
};

const REGISTRY_BY_LOWER: Record<string, LucideIcon> = {
  ...EMOJI_AND_ALIAS_MAP,
  ...Object.fromEntries(
    CATEGORY_ICON_OPTIONS.map((opt) => [opt.key.toLowerCase(), opt.Icon]),
  ),
};

export function resolveCategoryIcon(iconName?: string | null): LucideIcon {
  if (!iconName || typeof iconName !== "string") return Sparkles;
  const trimmed = iconName.trim();
  if (!trimmed) return Sparkles;
  return REGISTRY_BY_LOWER[trimmed.toLowerCase()] || Sparkles;
}

export const CategoryIcon: React.FC<{
  name?: string | null;
  className?: string;
  strokeWidth?: number;
}> = ({ name, className = "size-5", strokeWidth = 1.8 }) => {
  const IconComponent = resolveCategoryIcon(name);
  return <IconComponent className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
};
