import React, { useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

interface AdminMarketplacePaginationProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  itemLabel?: string;
  pageSizeOptions?: number[];
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
}

export const AdminMarketplacePagination: React.FC<
  AdminMarketplacePaginationProps
> = ({
  page,
  limit,
  total,
  totalPages,
  itemLabel = "items",
  pageSizeOptions = [12, 24, 48, 100],
  onPageChange,
  onLimitChange,
}) => {
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const from = total === 0 ? 0 : (safePage - 1) * limit + 1;
  const to = Math.min(total, safePage * limit);

  const pageTokens = useMemo(() => {
    if (safeTotalPages <= 7) {
      return Array.from({ length: safeTotalPages }, (_, i) => i + 1);
    }
    const items: Array<number | "ellipsis-left" | "ellipsis-right"> = [1];
    const start = Math.max(2, safePage - 1);
    const end = Math.min(safeTotalPages - 1, safePage + 1);
    if (start > 2) items.push("ellipsis-left");
    for (let p = start; p <= end; p++) items.push(p);
    if (end < safeTotalPages - 1) items.push("ellipsis-right");
    items.push(safeTotalPages);
    return items;
  }, [safePage, safeTotalPages]);

  if (total === 0) return null;

  return (
    <div className="admin-surface px-4 py-3 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-base-content/70">
      <div className="flex flex-wrap items-center gap-3">
        <p className="tabular-nums">
          Showing{" "}
          <span className="font-semibold text-base-content">{from}</span>–
          <span className="font-semibold text-base-content">{to}</span> of{" "}
          <span className="font-semibold text-base-content">{total}</span>{" "}
          {itemLabel}
        </p>

        {onLimitChange && (
          <label className="inline-flex items-center gap-1.5 text-xs">
            <span className="text-base-content/55">Per page:</span>
            <select
              aria-label="Items per page"
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="select select-xs select-bordered rounded-lg tabular-nums font-medium"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1" role="navigation" aria-label="Pagination controls">
        <button
          type="button"
          onClick={() => onPageChange(1)}
          disabled={safePage <= 1}
          aria-label="First page"
          className="btn btn-xs btn-ghost border border-base-300/80 rounded-lg"
        >
          <ChevronsLeft className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
          className="btn btn-xs btn-ghost border border-base-300/80 rounded-lg gap-1"
        >
          <ChevronLeft className="size-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </button>

        <div className="flex items-center gap-1 mx-0.5">
          {pageTokens.map((tok) =>
            typeof tok === "string" ? (
              <span
                key={tok}
                className="px-1.5 text-base-content/45 select-none"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={tok}
                type="button"
                onClick={() => onPageChange(tok)}
                aria-current={tok === safePage ? "page" : undefined}
                className={`btn btn-xs min-w-7 rounded-lg tabular-nums ${
                  tok === safePage
                    ? "btn-primary font-bold"
                    : "btn-ghost border border-base-300/80 font-medium"
                }`}
              >
                {tok}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= safeTotalPages}
          aria-label="Next page"
          className="btn btn-xs btn-ghost border border-base-300/80 rounded-lg gap-1"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onPageChange(safeTotalPages)}
          disabled={safePage >= safeTotalPages}
          aria-label="Last page"
          className="btn btn-xs btn-ghost border border-base-300/80 rounded-lg"
        >
          <ChevronsRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
};
