import { create } from "zustand";
import { useAppearanceStore } from "./useAppearanceStore.js";

// Compatibility facade for older callers. The appearance store owns the
// account theme and persists it through the shared backend preference API.
export const useThemeStore = create(() => ({
  theme: useAppearanceStore.getState().appearance.theme,
  setTheme: (theme) => useAppearanceStore.getState().setAppearance("theme", theme),
}));

useAppearanceStore.subscribe((state) => {
  useThemeStore.setState({ theme: state.appearance.theme });
});
