import { usePermissions } from "../roles";
import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Empty, Input, Modal } from "../../ui";
import { FiCornerDownLeft, FiSearch } from "react-icons/fi";
import type { UserRole } from "../../types/auth";
import { navFor } from "../../config/navigation";

/** Jump to any page this role can open. Opens with Ctrl+K / ⌘K or the search box in the top bar. */
export default function CommandPalette({ role, open, onClose }: { role: UserRole; open: boolean; onClose: () => void }) {
  const permissions = usePermissions();
  const navigate = useNavigate();
  const [term, setTerm] = useState(""); const [index, setIndex] = useState(0);
  const items = useMemo(() => navFor(role, permissions).flatMap((s) => s.items.map((i) => ({ ...i, section: s.title }))), [role]);
  const results = useMemo(() => {
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? items.filter((i) => { const hay = `${i.label} ${i.section} ${i.description} ${i.keywords ?? ""}`.toLowerCase(); return words.every((w) => hay.includes(w)); }) : items;
  }, [items, term]);
  useEffect(() => { setIndex(0); }, [term, open]);
  useEffect(() => { if (open) setTerm(""); }, [open]);

  const go = (path?: string) => { if (!path) return; onClose(); navigate(path); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
    if (e.key === "Enter") { e.preventDefault(); go(results[index]?.path); }
  };

  return (
    <Modal open={open} onCancel={onClose} footer={null} closable={false} width={560} className="command-palette" destroyOnHidden>
      <Input autoFocus size="large" prefix={<FiSearch />} placeholder="Go to a page… (try “payouts”, “reviews”, “bank”)" value={term} onChange={(e) => setTerm(e.target.value)} onKeyDown={onKey} aria-label="Search pages" />
      <ul className="palette-list" role="listbox">
        {results.map((r, i) => (
          <li key={r.path + r.label} role="option" aria-selected={i === index}>
            <button type="button" className={i === index ? "active" : ""} onMouseEnter={() => setIndex(i)} onClick={() => go(r.path)}>
              <r.icon /><span><strong>{r.label}</strong><small>{r.section} · {r.description}</small></span>{i === index && <FiCornerDownLeft />}
            </button>
          </li>
        ))}
        {!results.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No page matches" />}
      </ul>
    </Modal>
  );
}
