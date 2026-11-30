import React from "react";
import { ArrowRight, Sparkles } from "lucide-react";

export const AIToolCard = ({
  tool,
  onSelect,
  categoryTitle = "",
  className = "",
}) => {
  const Icon = tool.icon || Sparkles;

  return (
    <div
      onClick={() => onSelect && onSelect(tool)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect && onSelect(tool);
        }
      }}
      className={`group relative flex flex-col justify-between rounded-2xl border border-base-300/80 bg-base-100 p-4 sm:p-5 shadow-2xs transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md active:translate-y-0 cursor-pointer select-none text-left ${className}`}
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary border border-primary/20 shadow-2xs transition-transform duration-150 group-hover:scale-105">
            <Icon className="size-5" />
          </span>
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {tool.popular && (
              <span className="badge badge-xs bg-primary/15 text-primary border border-primary/30 font-bold px-2 py-0.5 rounded-full">
                Popular
              </span>
            )}
            {categoryTitle && (
              <span className="badge badge-xs bg-base-200 text-base-content/60 border-0 font-medium px-2 py-0.5 rounded-full">
                {categoryTitle}
              </span>
            )}
          </div>
        </div>

        <h4 className="text-sm sm:text-[15px] font-semibold text-base-content leading-snug tracking-tight mb-1.5 group-hover:text-primary transition-colors">
          {tool.name}
        </h4>

        <p className="text-xs text-base-content/65 line-clamp-2 leading-relaxed">
          {tool.desc}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-base-200 flex items-center justify-between text-xs font-semibold text-primary">
        <span className="flex items-center gap-1 group-hover:underline">
          Open tool
        </span>
        <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-1" />
      </div>
    </div>
  );
};

export default AIToolCard;
