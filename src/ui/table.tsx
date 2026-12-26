"use client";
/* eslint-disable @typescript-eslint/no-explicit-any -- cell values come from arbitrary record fields (same contract as antd's Table). */
import { Fragment, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode } from "react";
import { FiChevronRight, FiLoader } from "react-icons/fi";
import { Checkbox, Pagination, type PaginationProps } from "./controls";
import { Empty } from "./display";
import { cx, type Key } from "./util";

export interface ColumnType<T> {
  title?: ReactNode;
  dataIndex?: string | number | readonly (string | number)[];
  key?: Key;
  render?: (value: any, record: T, index: number) => ReactNode;
  width?: number | string;
  minWidth?: number;
  align?: "left" | "center" | "right";
  fixed?: "left" | "right" | boolean;
  className?: string;
  ellipsis?: boolean;
  hidden?: boolean;
  responsive?: ("xs" | "sm" | "md" | "lg" | "xl")[];
}
export type ColumnsType<T> = ColumnType<T>[];

export interface TableRowSelection<T> { selectedRowKeys?: Key[]; onChange?: (keys: Key[], rows: T[]) => void; getCheckboxProps?: (r: T) => { disabled?: boolean } }
export interface TableProps<T> {
  dataSource?: readonly T[];
  columns?: ColumnsType<T>;
  rowKey?: string | ((r: T) => Key);
  pagination?: false | (PaginationProps & { position?: string[] });
  loading?: boolean;
  locale?: { emptyText?: ReactNode };
  scroll?: { x?: number | string | true; y?: number | string };
  size?: "small" | "middle" | "large";
  onRow?: (r: T, index?: number) => HTMLAttributes<HTMLTableRowElement>;
  rowClassName?: string | ((r: T, index: number) => string);
  rowSelection?: TableRowSelection<T>;
  expandable?: { expandedRowRender: (r: T, index: number) => ReactNode; rowExpandable?: (r: T) => boolean };
  summary?: (data: readonly T[]) => ReactNode;
  bordered?: boolean;
  sticky?: boolean;
  showHeader?: boolean;
  className?: string;
  style?: CSSProperties;
  caption?: ReactNode;
  "aria-label"?: string;
}

const cell = (r: any, idx: ColumnType<any>["dataIndex"]) => (idx === undefined ? undefined : Array.isArray(idx) ? idx.reduce((o, k) => o?.[k], r) : r?.[idx as string | number]);

export function Table<T extends object>({ dataSource = [], columns = [], rowKey = "key", pagination, loading, locale, scroll, size = "middle", onRow, rowClassName, rowSelection, expandable, summary, bordered, sticky, showHeader = true, className, style, caption, ...aria }: TableProps<T>) {
  const p = pagination === false ? null : pagination ?? {};
  const [ownPage, setOwnPage] = useState(p?.defaultCurrent ?? 1);
  const [ownSize, setOwnSize] = useState(10);
  const [open, setOpen] = useState<Set<Key>>(new Set());
  const cols = columns.filter((c) => !c.hidden);
  const keyOf = (r: T, i: number): Key => (typeof rowKey === "function" ? rowKey(r) : ((r as Record<string, unknown>)[rowKey] as Key) ?? i);

  const total = p?.total ?? dataSource.length;
  const pageSize = p?.pageSize ?? ownSize;
  const page = Math.max(1, Math.min(p?.current ?? ownPage, Math.ceil(total / pageSize)));
  // Server-paged data already contains only the requested page.
  const local = p && dataSource.length > pageSize;
  const offset = local ? (page - 1) * pageSize : 0;
  const rows = local ? dataSource.slice(offset, offset + pageSize) : dataSource;

  const selected = new Set(rowSelection?.selectedRowKeys ?? []);
  const selectable = rowSelection ? rows.flatMap((r, i) =>
    rowSelection.getCheckboxProps?.(r)?.disabled ? [] : [keyOf(r, offset + i)]) : [];
  const allOn = selectable.length > 0 && selectable.every(k => selected.has(k));
  const someOn = selectable.some(k => selected.has(k));
  const emitSel = (keys: Set<Key>) => rowSelection?.onChange?.([...keys], dataSource.filter((r, i) => keys.has(keyOf(r, i))));
  const colCount = cols.length + (rowSelection ? 1 : 0) + (expandable ? 1 : 0);
  const minWidth = scroll?.x === true ? "max-content" : scroll?.x;

  return (
    <div className={cx("ui-table-wrap", `ui-table-${size}`, bordered && "is-bordered", className)} style={style}>
      <div className={cx("ui-table-scroll", sticky && "is-sticky")} style={scroll?.y ? { maxHeight: scroll.y } : undefined}>
        <table className="ui-table" style={{ minWidth }} aria-busy={loading || undefined} aria-label={aria["aria-label"]}>
          {caption && <caption>{caption}</caption>}
          {showHeader && (
            <thead>
              <tr>
                {expandable && <th className="ui-table-narrow" aria-label="Expand" />}
                {rowSelection && <th className="ui-table-narrow"><Checkbox checked={allOn} indeterminate={!allOn && someOn} disabled={!selectable.length} aria-label="Select all rows" onChange={() => { const next = new Set(selected); selectable.forEach(k => allOn ? next.delete(k) : next.add(k)); emitSel(next); }} /></th>}
                {cols.map((c, i) => <th key={String(c.key ?? c.dataIndex ?? i)} scope="col" style={{ width: c.width, minWidth: c.minWidth, textAlign: c.align }} className={cx(c.fixed && `is-fixed-${c.fixed === true ? "left" : c.fixed}`, c.responsive && "is-responsive", c.className)}>{c.title}</th>)}
              </tr>
            </thead>
          )}
          <tbody>
            {!rows.length ? (
              <tr className="ui-table-empty-row"><td colSpan={colCount}>{loading ? <div className="ui-table-placeholder"><FiLoader className="ui-spin-icon" /> Loading…</div> : locale?.emptyText ?? <Empty />}</td></tr>
            ) : rows.map((r, i) => {
              const k = keyOf(r, offset + i);
              const rowProps = onRow?.(r, i) ?? {};
              const clickable = !!rowProps.onClick;
              const canExpand = expandable && (expandable.rowExpandable?.(r) ?? true);
              const isOpen = open.has(k);
              return (
                <Fragment key={k}>
                  <tr {...rowProps}
                    className={cx(clickable && "is-clickable", selected.has(k) && "is-selected", typeof rowClassName === "function" ? rowClassName(r, i) : rowClassName, rowProps.className)}
                    {...(clickable ? { tabIndex: 0, onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => { rowProps.onKeyDown?.(e); if (e.key === "Enter" && e.target === e.currentTarget) rowProps.onClick?.(e as never); } } : {})}>
                    {expandable && <td className="ui-table-narrow" onClick={(e) => e.stopPropagation()}>{canExpand && <button type="button" className={cx("ui-table-expand", isOpen && "is-open")} aria-expanded={isOpen} aria-label={isOpen ? "Collapse row" : "Expand row"} onClick={() => setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}><FiChevronRight /></button>}</td>}
                    {rowSelection && <td className="ui-table-narrow" onClick={(e) => e.stopPropagation()}><Checkbox checked={selected.has(k)} disabled={rowSelection.getCheckboxProps?.(r)?.disabled} aria-label="Select row" onChange={() => { const n = new Set(selected); if (n.has(k)) n.delete(k); else n.add(k); emitSel(n); }} /></td>}
                    {cols.map((c, ci) => {
                      const v = cell(r, c.dataIndex);
                      const content = c.render ? c.render(v, r, i) : (v as ReactNode);
                      return <td key={String(c.key ?? c.dataIndex ?? ci)} style={{ textAlign: c.align }} className={cx(c.ellipsis && "is-ellipsis", c.fixed && `is-fixed-${c.fixed === true ? "left" : c.fixed}`, c.className)} data-label={typeof c.title === "string" ? c.title : undefined}>{content ?? null}</td>;
                    })}
                  </tr>
                  {canExpand && isOpen && <tr className="ui-table-expanded"><td colSpan={colCount}>{expandable!.expandedRowRender(r, i)}</td></tr>}
                </Fragment>
              );
            })}
          </tbody>
          {summary && rows.length > 0 && <tfoot>{summary(dataSource)}</tfoot>}
        </table>
        {loading && rows.length > 0 && <div className="ui-table-loading" aria-hidden><FiLoader className="ui-spin-icon" /></div>}
      </div>
      {p && !(p.hideOnSinglePage && total <= pageSize) && (total > pageSize || p.showSizeChanger) && (
        <Pagination {...p} className="ui-table-pagination" current={page} total={total} pageSize={pageSize} onChange={(pg, ps) => { setOwnPage(pg); setOwnSize(ps); p.onChange?.(pg, ps); }} />
      )}
    </div>
  );
}

/** antd-style summary row helpers. */
const SummaryRow = ({ children }: { children?: ReactNode }) => <tr className="ui-table-summary">{children}</tr>;
const SummaryCell = ({ children, index: _i, colSpan, align }: { children?: ReactNode; index?: number; colSpan?: number; align?: "left" | "center" | "right" }) => <td colSpan={colSpan} style={{ textAlign: align }}>{children}</td>;
Table.Summary = Object.assign(({ children }: { children?: ReactNode }) => <>{children}</>, { Row: SummaryRow, Cell: SummaryCell });
