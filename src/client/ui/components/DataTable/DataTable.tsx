import { useId, useMemo, useState, type ReactNode } from 'react';
import { SortIcon } from '../../lib/icons';
import { announce } from '../../lib/announce';
import './DataTable.css';

export type SortDirection = 'ascending' | 'descending';

export interface SortState {
  columnId: string;
  direction: SortDirection;
}

export interface Column<T> {
  id: string;
  header: ReactNode;
  /** Plain text name used in announcements. Defaults to header when it is a string. */
  headerText?: string;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable. */
  sortValue?: (row: T) => string | number;
  align?: 'start' | 'end';
  /** Marks this column's cells as row headers (th scope="row"). Use it on the column that names the row. */
  rowHeader?: boolean;
  /** Content for the totals row. */
  footer?: ReactNode;
}

export interface DataTableProps<T> {
  caption: ReactNode;
  /** Hide the caption visually; it is still read and still names the scroll region. */
  captionHidden?: boolean;
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  sort?: SortState | null;
  defaultSort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  /** Adds a checkbox column. */
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  /** Names a row for its checkbox, such as the request title. */
  getRowLabel?: (row: T) => string;
  loading?: boolean;
  /** Shown in place of rows when there are none. Use an EmptyState. */
  emptyContent?: ReactNode;
}

function compare(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * A native table with a caption, column scopes, aria-sort on sortable
 * headers, optional row selection, a totals row, and a labelled, focusable
 * scroll region for narrow screens.
 */
export function DataTable<T>({
  caption,
  captionHidden,
  columns,
  rows,
  getRowId,
  sort,
  defaultSort = null,
  onSortChange,
  selectable,
  selectedIds,
  onSelectionChange,
  getRowLabel,
  loading,
  emptyContent,
}: DataTableProps<T>) {
  const captionId = useId();
  const [internalSort, setInternalSort] = useState<SortState | null>(defaultSort);
  const [internalSelection, setInternalSelection] = useState<string[]>([]);
  const activeSort = sort === undefined ? internalSort : sort;
  const selection = selectedIds ?? internalSelection;

  const sortedRows = useMemo(() => {
    if (!activeSort) return rows;
    const column = columns.find((c) => c.id === activeSort.columnId);
    if (!column?.sortValue) return rows;
    const factor = activeSort.direction === 'ascending' ? 1 : -1;
    const value = column.sortValue;
    return [...rows].sort((a, b) => compare(value(a), value(b)) * factor);
  }, [rows, columns, activeSort]);

  function changeSort(column: Column<T>) {
    const direction: SortDirection =
      activeSort?.columnId === column.id && activeSort.direction === 'ascending' ? 'descending' : 'ascending';
    const next = { columnId: column.id, direction };
    setInternalSort(next);
    onSortChange?.(next);
    const name = column.headerText ?? (typeof column.header === 'string' ? column.header : column.id);
    announce(`Sorted by ${name}, ${direction}`);
  }

  function setSelection(ids: string[]) {
    setInternalSelection(ids);
    onSelectionChange?.(ids);
  }

  const rowIds = sortedRows.map(getRowId);
  const selectedCount = rowIds.filter((id) => selection.includes(id)).length;
  const allSelected = rowIds.length > 0 && selectedCount === rowIds.length;
  const someSelected = selectedCount > 0 && !allSelected;
  const hasFooter = columns.some((c) => c.footer !== undefined);
  const columnCount = columns.length + (selectable ? 1 : 0);

  return (
    // A scrollable region must be reachable by keyboard so its content can be scrolled (axe: scrollable-region-focusable).
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <section className="ui-table-scroll" aria-labelledby={captionId} tabIndex={0}>
      <table className="ui-table" aria-busy={loading || undefined}>
        <caption id={captionId} className={captionHidden ? 'visually-hidden' : 'ui-table__caption'}>
          {caption}
        </caption>
        <thead>
          <tr>
            {selectable && (
              <td className="ui-table__select">
                <input
                  type="checkbox"
                  aria-label="Select all rows"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected;
                  }}
                  disabled={rowIds.length === 0}
                  onChange={(event) =>
                    setSelection(
                      event.target.checked
                        ? [...new Set([...selection, ...rowIds])]
                        : selection.filter((id) => !rowIds.includes(id)),
                    )
                  }
                />
              </td>
            )}
            {columns.map((column) => {
              const direction = activeSort?.columnId === column.id ? activeSort.direction : undefined;
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={column.sortValue ? (direction ?? 'none') : undefined}
                  className={column.align === 'end' ? 'ui-table__cell--end' : undefined}
                >
                  {column.sortValue ? (
                    <button type="button" className="ui-table__sort" onClick={() => changeSort(column)}>
                      {column.header}
                      <SortIcon size={16} direction={direction ?? 'none'} />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td colSpan={columnCount} className="ui-table__status">
                <span className="ui-table__spinner" aria-hidden="true" />
                Loading…
              </td>
            </tr>
          ) : sortedRows.length === 0 ? (
            <tr>
              <td colSpan={columnCount} className="ui-table__status">
                {emptyContent ?? 'No rows to show.'}
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => {
              const id = getRowId(row);
              const selected = selection.includes(id);
              return (
                <tr key={id} className={selected ? 'ui-table__row--selected' : undefined}>
                  {selectable && (
                    <td className="ui-table__select">
                      <input
                        type="checkbox"
                        aria-label={`Select ${getRowLabel ? getRowLabel(row) : id}`}
                        checked={selected}
                        onChange={(event) =>
                          setSelection(event.target.checked ? [...selection, id] : selection.filter((s) => s !== id))
                        }
                      />
                    </td>
                  )}
                  {columns.map((column) => {
                    const className = column.align === 'end' ? 'ui-table__cell--end' : undefined;
                    return column.rowHeader ? (
                      <th key={column.id} scope="row" className={className}>{column.cell(row)}</th>
                    ) : (
                      <td key={column.id} className={className}>{column.cell(row)}</td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
        {hasFooter && !loading && sortedRows.length > 0 && (
          <tfoot>
            <tr>
              {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label */}
              {selectable && <td />}
              {columns.map((column, index) =>
                index === 0 ? (
                  <th key={column.id} scope="row" className={column.align === 'end' ? 'ui-table__cell--end' : undefined}>
                    {column.footer}
                  </th>
                ) : (
                  <td key={column.id} className={column.align === 'end' ? 'ui-table__cell--end' : undefined}>
                    {column.footer}
                  </td>
                ),
              )}
            </tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}
