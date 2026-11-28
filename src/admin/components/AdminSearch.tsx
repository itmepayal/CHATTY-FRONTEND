import React from "react";
import { Search, X } from "lucide-react";

interface AdminSearchProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export const AdminSearch: React.FC<AdminSearchProps> = ({
  value,
  onChange,
  placeholder = "Search...",
  className = "",
}) => {
  return (
    <label
      className={`input input-bordered input-sm flex items-center gap-2 rounded-xl bg-base-100 w-full sm:w-72 ${className}`}
    >
      <Search className="size-4 text-base-content/50 shrink-0" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="grow text-sm bg-transparent focus:outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="btn btn-ghost btn-xs btn-circle"
          aria-label="Clear search"
        >
          <X className="size-3.5" />
        </button>
      )}
    </label>
  );
};
