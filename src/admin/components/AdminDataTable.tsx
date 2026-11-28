import React from "react";
import { ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import type { PaginationMeta } from "../types/admin.types";
import { AdminPagination } from "./AdminPagination";
import { AdminEmptyState } from "./AdminEmptyState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";

export interface TableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  className?: string;
  render: (row: T) => React.ReactNode;
}

interface AdminDataTableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  pagination?: PaginationMeta;
  onPageChange?: (page: number) => void;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
  onSort?: (key: string) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

export function AdminDataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  pagination,
  onPageChange,
  sortBy,
  sortOrder,
  onSort,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: AdminDataTableProps<T>) {
  if (loading) {
    return <AdminLoadingSkeleton rows={6} />;
  }

  if (!data || data.length === 0) {
    return (
      <AdminEmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div className="admin-surface overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table table-sm w-full">
          <thead className="bg-base-200/55 text-base-content/65 text-[11px] font-semibold uppercase tracking-wider border-b border-base-300/80">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`py-3 ${col.className || ""}`}>
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-primary transition-colors cursor-pointer admin-focus-ring rounded"
                    >
                      {col.header}
                      {sortBy === col.key ? (
                        sortOrder === "asc" ? (
                          <ArrowUp className="size-3 text-primary" />
                        ) : (
                          <ArrowDown className="size-3 text-primary" />
                        )
                      ) : (
                        <ArrowUpDown className="size-3 opacity-35" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-base-300/55">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                className="hover:bg-base-200/40 transition-colors"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`py-3 align-middle ${col.className || ""}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pagination && onPageChange && (
        <div className="px-4 pb-4 bg-base-100">
          <AdminPagination pagination={pagination} onPageChange={onPageChange} />
        </div>
      )}
    </div>
  );
}
