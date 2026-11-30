import React from "react";

export interface AdminTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

interface AdminTabsProps {
  tabs: AdminTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  className?: string;
}

export const AdminTabs: React.FC<AdminTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  className = "",
}) => {
  return (
    <div
      role="tablist"
      className={`flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-base-100 border border-base-300/80 ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`btn btn-xs sm:btn-sm rounded-xl font-semibold gap-1.5 transition-all admin-focus-ring ${
              isActive
                ? "btn-primary shadow-xs"
                : "btn-ghost text-base-content/70 hover:text-base-content"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`badge badge-xs tabular-nums ${
                  isActive ? "bg-primary-content/20 text-primary-content border-0" : "badge-ghost"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
