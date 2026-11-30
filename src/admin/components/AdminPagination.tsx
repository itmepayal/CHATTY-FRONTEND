import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "../types/admin.types";

interface AdminPaginationProps {
  pagination?: PaginationMeta;
  onPageChange: (nextPage: number) => void;
}

export const AdminPagination: React.FC<AdminPaginationProps> = ({
  pagination,
  onPageChange,
}) => {
  if (!pagination || pagination.totalPages <= 1) return null;
  const { page, totalPages, total, limit } = pagination;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-base-300 text-xs text-base-content/70">
      <p className="tabular-nums">
        Showing <span className="font-semibold text-base-content">{from}</span>–
        <span className="font-semibold text-base-content">{to}</span> of{" "}
        <span className="font-semibold text-base-content">{total}</span> results
      </p>
      <div className="join">
        <button
          type="button"
          className="btn btn-sm join-item rounded-l-xl"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
          Prev
        </button>
        <button type="button" className="btn btn-sm join-item btn-ghost pointer-events-none tabular-nums">
          Page {page} / {totalPages}
        </button>
        <button
          type="button"
          className="btn btn-sm join-item rounded-r-xl"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
};
