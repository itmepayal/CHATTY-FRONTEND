import { THEME } from "../../constants/index.js";
import { THEMES_LIST } from "../../config/appearance.config.js";
import { applyTheme, useAppearanceStore } from "../../store/useAppearanceStore.js";
import { useAuthStore } from "../../store/useAuthStore.js";

const THEME_CACHE_KEY = "chatty-theme";

export const ALL_CHATTY_THEMES: readonly string[] =
  THEMES_LIST && THEMES_LIST.length > 0 ? THEMES_LIST : THEME;

const VALID_THEME_SET = new Set(ALL_CHATTY_THEMES);

export function getActiveChattyTheme(): string {
  if (typeof document !== "undefined") {
    const domTheme = document.documentElement.getAttribute("data-theme");
    if (domTheme && VALID_THEME_SET.has(domTheme)) return domTheme;
  }
  const storeTheme = useAppearanceStore.getState()?.appearance?.theme;
  if (storeTheme && VALID_THEME_SET.has(storeTheme)) return storeTheme;
  try {
    const cached = localStorage.getItem(THEME_CACHE_KEY);
    if (cached && VALID_THEME_SET.has(cached)) return cached;
  } catch {
    // ignore storage errors
  }
  return "light";
}

export function hydrateChattyTheme(): string {
  let target = "light";
  try {
    const cached = localStorage.getItem(THEME_CACHE_KEY);
    if (cached && VALID_THEME_SET.has(cached)) {
      target = cached;
    } else {
      const storeTheme = useAppearanceStore.getState()?.appearance?.theme;
      if (storeTheme && VALID_THEME_SET.has(storeTheme)) target = storeTheme;
    }
  } catch {
    target = "light";
  }
  applyTheme(target);
  return target;
}

export function applyAndPersistChattyTheme(themeName: string): void {
  if (!VALID_THEME_SET.has(themeName)) return;

  applyTheme(themeName);

  const hasChatSession = Boolean(useAuthStore.getState()?.authUser);
  if (hasChatSession) {
    useAppearanceStore.getState().setAppearance("theme", themeName);
  } else {
    const prevAppearance = useAppearanceStore.getState().appearance;
    useAppearanceStore.setState({
      appearance: { ...prevAppearance, theme: themeName },
    });
  }
}
