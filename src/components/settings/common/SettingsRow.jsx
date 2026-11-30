import { motion } from "framer-motion";
import { SETTINGS_VARIANTS } from "./settingsTokens";

/**
 * SettingsRow
 * Robust, production-grade row component for Settings pages.
 * Uses clean flexbox architecture to guarantee that title and description
 * never compress vertically or break character-by-character.
 */
export default function SettingsRow({
  title,
  desc,
  icon: Icon = null,
  badge = null,
  toggle = null,
  children = null,
  stack = false,
  wide = false,
  disabled = false,
  className = "",
}) {
  return (
    <motion.div
      variants={SETTINGS_VARIANTS.item}
      animate={{ opacity: disabled ? 0.5 : 1 }}
      className={`py-3.5 sm:py-4 transition-opacity ${className}`}
    >
      <div className="flex flex-col gap-2.5 sm:gap-3 w-full min-w-0">
        {/* Main Row: [Icon] [Title + Desc] [Toggle / Inline Action] */}
        <div className="flex items-start sm:items-center justify-between gap-3 sm:gap-4 w-full min-w-0">
          <div className="flex items-start sm:items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
            {Icon && (
              <span
                className="flex size-9 sm:size-10 shrink-0 items-center justify-center rounded-xl bg-base-200/80 text-base-content/75 border border-base-300/60 mt-0.5 sm:mt-0 shadow-2xs"
                aria-hidden="true"
              >
                <Icon className="size-4 sm:size-4.5" />
              </span>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <h3 className="text-sm sm:text-base font-semibold text-base-content leading-snug break-normal">
                  {title}
                </h3>
                {badge && (
                  <span className="badge badge-primary badge-xs font-bold shrink-0 tracking-wide">
                    {badge}
                  </span>
                )}
              </div>
              {desc && (
                <p className="mt-0.5 text-xs sm:text-sm text-base-content/65 leading-relaxed break-normal [overflow-wrap:anywhere]">
                  {desc}
                </p>
              )}
            </div>
          </div>

          {/* Right Action / Toggle */}
          {toggle && (
            <div className="shrink-0 flex items-center justify-center self-start sm:self-center ml-2">
              {toggle}
            </div>
          )}
        </div>

        {/* Extended Controls (Sliders, Dropdowns, Sub-Forms, Banners) */}
        {children && (
          <div className={`w-full min-w-0 ${Icon ? "sm:pl-[52px]" : ""} pt-1`}>
            {children}
          </div>
        )}
      </div>
    </motion.div>
  );
}
