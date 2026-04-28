import React, { useEffect, useMemo, useState } from "react";
import { Input } from "./input";
import { Button } from "./button";
import { 
  ChevronLeft, 
  ChevronRight, 
  ChevronsLeft, 
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  Loader2,
} from "lucide-react";

interface Column {
  key: string;
  header: string;
  sortable?: boolean;
  filterable?: boolean;
  width?: string;
  render?: (value: any, row: any) => React.ReactNode;
}

interface DataTableProps {
  data: any[];
  columns: Column[];
  pageSize?: number;
  searchable?: boolean;
  className?: string;
  onRowClick?: (row: any) => void;
  tableLayout?: "fixed" | "auto";
  manualPagination?: boolean;
  currentPage?: number;
  totalPages?: number;
  totalItems?: number;
  onPageChange?: (page: number) => void;
  rowKey?: string | ((row: any) => string);
  renderSubRow?: (row: any) => React.ReactNode;
  isRowExpanded?: (row: any) => boolean;
  onToggleRowExpanded?: (row: any) => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchDebounceMs?: number;
  isLoading?: boolean;
  /** Background fetch (e.g. next page) — show a small indicator without replacing table rows */
  isRefreshing?: boolean;
  expandToggleColumnKey?: string;
  maxVisibleRows?: number;
}

export function DataTable({ 
  data, 
  columns, 
  pageSize = 10, 
  searchable = true,
  className = "",
  onRowClick,
  tableLayout = "auto",
  manualPagination = false,
  currentPage: controlledPage = 1,
  totalPages: controlledTotalPages = 1,
  totalItems: controlledTotalItems,
  onPageChange,
  rowKey,
  renderSubRow,
  isRowExpanded,
  onToggleRowExpanded,
  searchPlaceholder = "Search all columns...",
  searchValue,
  onSearchChange,
  searchDebounceMs = 150,
  isLoading = false,
  isRefreshing = false,
  expandToggleColumnKey,
  maxVisibleRows,
}: DataTableProps) {
  const [localCurrentPage, setLocalCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  const [localSearchTerm, setLocalSearchTerm] = useState("");
  const [searchInputValue, setSearchInputValue] = useState(searchValue ?? "");

  const getDisplayValue = (value: unknown): string => {
    if (Array.isArray(value)) return value.join(", ");
    if (value === undefined || value === null) return "";
    return String(value);
  };

  const searchTerm = onSearchChange ? searchInputValue : localSearchTerm;

  useEffect(() => {
    if (!onSearchChange) return;
    if (typeof searchValue !== "string") return;
    setSearchInputValue(searchValue);
  }, [onSearchChange, searchValue]);

  useEffect(() => {
    if (!onSearchChange) return;
    if (searchInputValue === (searchValue ?? "")) return;
    const timer = setTimeout(() => {
      onSearchChange(searchInputValue);
    }, searchDebounceMs);
    return () => clearTimeout(timer);
  }, [onSearchChange, searchInputValue, searchDebounceMs, searchValue]);

  // Filter and search data
  const filteredData = useMemo(() => {
    let filtered = data;

    // Apply search
    if (searchTerm && !manualPagination && !onSearchChange) {
      filtered = filtered.filter(row =>
        columns.some(col => {
          const value = row[col.key];
          return getDisplayValue(value).toLowerCase().includes(searchTerm.toLowerCase());
        })
      );
    }

    return filtered;
  }, [data, searchTerm, columns, manualPagination, onSearchChange]);

  // Sort data
  const sortedData = useMemo(() => {
    if (!sortConfig) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aValue = a[sortConfig.key];
      const bValue = b[sortConfig.key];

      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortConfig]);

  // Paginate data
  const paginatedData = useMemo(() => {
    if (manualPagination) return sortedData;
    const startIndex = (localCurrentPage - 1) * pageSize;
    return sortedData.slice(startIndex, startIndex + pageSize);
  }, [sortedData, localCurrentPage, pageSize, manualPagination]);

  const currentPage = manualPagination ? controlledPage : localCurrentPage;
  const totalPages = manualPagination ? controlledTotalPages : Math.ceil(sortedData.length / pageSize);
  const totalItems = manualPagination ? (controlledTotalItems ?? sortedData.length) : sortedData.length;
  const pageStart = totalItems === 0 ? 0 : ((currentPage - 1) * pageSize) + 1;
  const pageEnd = totalItems === 0 ? 0 : Math.min(((currentPage - 1) * pageSize) + paginatedData.length, totalItems);
  const tableMaxHeightPx = typeof maxVisibleRows === "number" ? (maxVisibleRows * 40) + 40 : null;

  /** Reserve a fixed-width status column so pager controls do not shift (all server- or client-paginated tables). */
  const reserveToolbarStatusStrip = isLoading || isRefreshing || totalPages > 1;

  const changePage = (nextPage: number) => {
    if (manualPagination) {
      onPageChange?.(nextPage);
      return;
    }
    setLocalCurrentPage(nextPage);
  };

  const handleSort = (key: string) => {
    setSortConfig(current => {
      if (current?.key === key) {
        return { key, direction: current.direction === 'asc' ? 'desc' : 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const getSortIcon = (key: string) => {
    if (!sortConfig || sortConfig.key !== key) {
      return <ArrowUpDown className="w-3 h-3 opacity-50" />;
    }
    return sortConfig.direction === 'asc' 
      ? <ArrowUp className="w-3 h-3" />
      : <ArrowDown className="w-3 h-3" />;
  };

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Search and Filters */}
      <div className="flex items-center justify-between gap-3">
        {searchable && (
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
            <Input
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => {
                const value = e.target.value;
                if (onSearchChange) {
                  setSearchInputValue(value);
                } else {
                  setLocalSearchTerm(value);
                }
                if (!manualPagination) setLocalCurrentPage(1);
              }}
              className="pl-10 h-8"
            />
          </div>
        )}
        
        <div className="flex items-center gap-4">
          {/* Fixed-width status so pager controls do not shift when loading appears or pages exist */}
          <div
            className={
              reserveToolbarStatusStrip
                ? "flex h-7 min-w-[7.25rem] max-w-[11rem] shrink-0 items-center justify-start text-xs text-slate-500"
                : "flex min-h-[1.75rem] items-center justify-start text-xs text-slate-500"
            }
          >
            {isLoading ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                Loading...
              </span>
            ) : isRefreshing ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                Updating…
              </span>
            ) : null}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => changePage(1)}
                disabled={currentPage === 1}
                aria-label="First page"
              >
                <ChevronsLeft className="w-3 h-3" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => changePage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="w-3 h-3" />
              </Button>
              <div className="flex items-center gap-1">
                {[...Array(Math.min(5, totalPages))].map((_, i) => {
                  let pageNum;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (currentPage <= 3) {
                    pageNum = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = currentPage - 2 + i;
                  }

                  return (
                    <Button
                      key={`top-${pageNum}`}
                      variant={currentPage === pageNum ? "default" : "outline"}
                      size="sm"
                      className="h-7 w-7 p-0 text-xs"
                      onClick={() => changePage(pageNum)}
                    >
                      {pageNum}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => changePage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                aria-label="Next page"
              >
                <ChevronRight className="w-3 h-3" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => changePage(totalPages)}
                disabled={currentPage === totalPages}
                aria-label="Last page"
              >
                <ChevronsRight className="w-3 h-3" />
              </Button>
            </div>
          )}
          <div className="text-xs text-slate-500">
            Showing {pageStart}-{pageEnd} of {totalItems} items
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="border border-slate-200 rounded-lg overflow-hidden relative">
        {isLoading ? (
          <div className="absolute inset-0 bg-white/50 dark:bg-slate-900/50 pointer-events-none z-10" />
        ) : null}
        <div
          className="overflow-auto"
          style={tableMaxHeightPx ? { maxHeight: `${tableMaxHeightPx}px` } : undefined}
        >
          <table className={`w-full ${tableLayout === "auto" ? "table-auto" : "table-fixed"}`}>
            <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 z-[1]">
              <tr>
                {columns.map((column) => (
                  <th 
                    key={column.key}
                    className={`px-3 py-2 text-left text-xs font-medium text-slate-600 ${column.width || ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{column.header}</span>
                      <div className="flex items-center gap-1">
                        {column.sortable !== false && (
                          <button
                            onClick={() => handleSort(column.key)}
                            className="hover:bg-slate-200 p-0.5 rounded"
                          >
                            {getSortIcon(column.key)}
                          </button>
                        )}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedData.map((row, index) => {
                const resolvedRowKey =
                  typeof rowKey === "function"
                    ? rowKey(row)
                    : rowKey
                      ? String(row[rowKey])
                      : String(index);
                const expanded = isRowExpanded?.(row) ?? false;
                return (
                  <React.Fragment key={resolvedRowKey}>
                    <tr
                      className={`hover:bg-slate-50 ${onRowClick ? 'cursor-pointer' : ''}`}
                      onClick={() => {
                        onRowClick?.(row);
                      }}
                    >
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          className="px-3 py-2 text-xs text-slate-900"
                          onClick={(event) => {
                            if (
                              expandToggleColumnKey &&
                              column.key === expandToggleColumnKey
                            ) {
                              event.stopPropagation();
                              onToggleRowExpanded?.(row);
                            }
                          }}
                        >
                          {column.render 
                            ? column.render(row[column.key], row)
                            : row[column.key]
                          }
                        </td>
                      ))}
                    </tr>
                    {renderSubRow && expanded ? (
                      <tr className="bg-slate-50">
                        <td className="px-3 py-2" colSpan={columns.length}>
                          {renderSubRow(row)}
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-xs text-slate-600">
            Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalItems)} of {totalItems} entries
          </div>
          
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => changePage(1)}
              disabled={currentPage === 1}
            >
              <ChevronsLeft className="w-3 h-3" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => changePage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
            >
              <ChevronLeft className="w-3 h-3" />
            </Button>
            
            <div className="flex items-center gap-1">
              {[...Array(Math.min(5, totalPages))].map((_, i) => {
                let pageNum;
                if (totalPages <= 5) {
                  pageNum = i + 1;
                } else if (currentPage <= 3) {
                  pageNum = i + 1;
                } else if (currentPage >= totalPages - 2) {
                  pageNum = totalPages - 4 + i;
                } else {
                  pageNum = currentPage - 2 + i;
                }
                
                return (
                  <Button
                    key={pageNum}
                    variant={currentPage === pageNum ? "default" : "outline"}
                    size="sm"
                    className="h-7 w-7 p-0 text-xs"
                    onClick={() => changePage(pageNum)}
                  >
                    {pageNum}
                  </Button>
                );
              })}
            </div>
            
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => changePage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
            >
              <ChevronRight className="w-3 h-3" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => changePage(totalPages)}
              disabled={currentPage === totalPages}
            >
              <ChevronsRight className="w-3 h-3" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}