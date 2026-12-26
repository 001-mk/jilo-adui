import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Dropdown, Empty, Input, Modal, Segmented, Skeleton, Tag, message } from "../../ui";
import { FiArrowLeft, FiExternalLink, FiFileText, FiMessageCircle, FiPackage, FiPaperclip, FiSearch, FiSend, FiZap } from "react-icons/fi";
import { dateLabel, money, titleCase } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { chatApi, type ChatConversation, type ChatFile, type ChatMessage, type ChatProductCard } from "../../api/commerce";
import { PageHero } from "../../components/ui";
import { PROJECT } from "../../config/project";

const MAX_FILES = 5;
const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,application/pdf";

/** Phone numbers, emails and UPI IDs: deals must stay on the marketplace (buyer protection, payments). */
const CONTACT = [/(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}\b/, /[\w.+-]+@[\w-]+\.[\w.]{2,}/, /\b[\w.-]{2,}@(?:ok\w+|ybl|ibl|axl|upi|paytm|apl|waaxis|wahdfc|waicici|wasbi)\b/i];
const hasContact = (t: string) => CONTACT.some((r) => r.test(t));
const QUICK_REPLIES = [
  { key: "thanks", label: "Thanks for asking", text: "Thanks for your message! " },
  { key: "stock", label: "In stock", text: "Yes, this is in stock and ships within 1–2 working days of your order." },
  { key: "custom", label: "Customization", text: "Yes, we can customize this. Please add the details (and a reference photo if you have one) in the customization box when you order." },
  { key: "size", label: "Size help", text: "Happy to help with the size. Could you share the measurements you need?" },
  { key: "delivery", label: "Delivery time", text: "Delivery usually takes 3–6 days after dispatch. You'll get the tracking link by email once it ships." },
];
const dayHeading = (iso: string) => { const d = new Date(iso); const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1); return d.toDateString() === today.toDateString() ? "Today" : d.toDateString() === y.toDateString() ? "Yesterday" : dateLabel(iso); };

const productHref = (p: ChatProductCard) => (PROJECT.storefrontUrl ? `${PROJECT.storefrontUrl}/products/${p.slug}` : undefined);
const timeLabel = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : dateLabel(iso);
};

/** Seller inbox: shoppers' questions before buying (customization, sizes, delivery). Unread conversations stay on top. */
export default function Messages() {
  const [params, setParams] = useSearchParams();
  const openId = params.get("id");
  const setOpen = (id: string | null) => { if (id) params.set("id", id); else params.delete("id"); setParams(params, { replace: true }); };
  const [filter, setFilter] = useState<"all" | "unread">(() => (params.get("unread") ? "unread" : "all"));
  const [search, setSearch] = useState(""); const term = useDeferredValue(search.trim());
  const query = { limit: 50, ...(filter === "unread" ? { unread: true } : {}), ...(term ? { search: term } : {}) };
  const list = useQuery({ queryKey: ["chats", query], queryFn: () => chatApi.list(query), refetchInterval: 20_000, placeholderData: (old) => old });
  const unread = (list.data?.items ?? []).filter((c) => c.unread > 0).length;

  return (
    <div className="modern-page">
      <PageHero kicker="Seller Hub" title="Messages" description="Shoppers ask about customization, sizes and delivery before they buy. Quick replies win orders. Never share phone numbers or payment details here." />
      <article className={`panel chat-layout ${openId ? "has-thread" : ""}`}>
        <aside className="chat-list">
          <div className="chat-list-tools">
            <Input prefix={<FiSearch />} placeholder="Search customer, product or message" value={search} onChange={(e) => setSearch(e.target.value)} allowClear />
            <Segmented value={filter} onChange={(v) => setFilter(v as typeof filter)} options={[{ value: "all", label: "All" }, { value: "unread", label: unread ? `Unread (${unread})` : "Unread" }]} />
          </div>
          {list.isLoading ? <Skeleton active paragraph={{ rows: 6 }} /> : !list.data?.items.length ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={filter === "unread" ? "You're all caught up" : "No messages yet. Shoppers can message you from your product and shop pages."} />
          ) : (
            <ul>
              {list.data.items.map((c) => <ConversationRow key={c.id} c={c} active={c.id === openId} onOpen={() => setOpen(c.id)} />)}
            </ul>
          )}
        </aside>
        <section className="chat-thread">
          {openId ? <Thread id={openId} onBack={() => setOpen(null)} /> : <Empty className="chat-empty" image={<FiMessageCircle size={42} />} description="Choose a conversation" />}
        </section>
      </article>
    </div>
  );
}

function ConversationRow({ c, active, onOpen }: { c: ChatConversation; active: boolean; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className={`chat-row ${active ? "active" : ""} ${c.unread > 0 ? "unread" : ""}`}>
        <Avatar>{c.customer.name.charAt(0).toUpperCase()}</Avatar>
        <span className="chat-row-text">
          <span className="chat-row-top"><strong>{c.customer.name}</strong><small>{timeLabel(c.lastMessageAt)}</small></span>
          {c.product && <small className="chat-row-product">{c.product.name}</small>}
          <span className="chat-row-last">{c.lastSender === "vendor" ? "You: " : ""}{c.lastMessage}</span>
        </span>
        {c.unread > 0 && <em className="nav-badge">{c.unread > 99 ? "99+" : c.unread}</em>}
      </button>
    </li>
  );
}

function Thread({ id, onBack }: { id: string; onBack: () => void }) {
  const client = useQueryClient();
  const thread = useQuery({ queryKey: ["chat", id], queryFn: () => chatApi.messages(id), refetchInterval: 10_000 });
  const [older, setOlder] = useState<ChatMessage[]>([]); const [hasOlder, setHasOlder] = useState<boolean | null>(null);
  const [text, setText] = useState(""); const [files, setFiles] = useState<ChatFile[]>([]); const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null); const bottom = useRef<HTMLDivElement>(null);
  const items = [...older, ...(thread.data?.items ?? [])];
  const last = thread.data?.items[thread.data.items.length - 1]?.id;

  useEffect(() => { setOlder([]); setHasOlder(null); setText(""); setFiles([]); }, [id]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [last]);
  // Opening a thread marks it read: refresh the list and the sidebar badge.
  useEffect(() => { if (thread.data) ["chats", "nav-counts"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); }, [thread.dataUpdatedAt]);

  const send = useMutation({
    mutationFn: () => chatApi.send(id, { body: text.trim() || undefined, attachments: files.length ? files : undefined }),
    onSuccess: () => { setText(""); setFiles([]); client.invalidateQueries({ queryKey: ["chat", id] }); client.invalidateQueries({ queryKey: ["chats"] }); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const loadOlder = async () => {
    const first = items[0]; if (!first) return;
    try { const page = await chatApi.messages(id, first.createdAt); setOlder((o) => [...page.items, ...o]); setHasOlder(page.hasMore); }
    catch (e) { message.error(getAuthError(e)); }
  };
  const attach = async (list: FileList | null) => {
    const picked = Array.from(list ?? []).slice(0, MAX_FILES - files.length);
    if (picked.some((f) => f.size > MAX_BYTES)) { message.error("Each file must be under 20 MB"); return; }
    setUploading(true);
    try { for (const f of picked) { const up = await chatApi.upload(f); setFiles((cur) => [...cur, up]); } }
    catch (e) { message.error(getAuthError(e)); } finally { setUploading(false); if (fileInput.current) fileInput.current.value = ""; }
  };
  const canSend = (text.trim().length > 0 || files.length > 0) && !uploading;
  const submit = () => {
    if (!canSend || send.isPending) return;
    if (hasContact(text)) Modal.confirm({ title: "Share contact details?", content: "This looks like a phone number, email or UPI ID. Orders and payments outside the marketplace aren't protected, and sharing contact details can get your store suspended. Keep the conversation here.", okText: "Send anyway", cancelText: "Edit message", okButtonProps: { danger: true }, onOk: () => send.mutateAsync() });
    else send.mutate();
  };

  if (thread.isLoading) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (!thread.data) return <Empty description="Conversation not found" />;
  const { conversation: c } = thread.data;
  const showOlder = hasOlder ?? thread.data.hasMore;

  return (
    <>
      <header className="chat-head">
        <Button type="text" className="chat-back" icon={<FiArrowLeft />} onClick={onBack} aria-label="Back to conversations" />
        <Avatar>{c.customer.name.charAt(0).toUpperCase()}</Avatar>
        <span><strong>{c.customer.name}</strong>{c.product && <small>About: {productHref(c.product) ? <a href={productHref(c.product)} target="_blank" rel="noreferrer">{c.product.name} <FiExternalLink /></a> : c.product.name}</small>}</span>
      </header>
      {!!c.orders?.length && (
        <div className="chat-orders">
          <small>Their orders with you:</small>
          {c.orders.map((o) => <Link key={o.id} to={`/orders?id=${o.id}`}><Tag color={o.customized ? "orange" : undefined} icon={<FiPackage />}>#{o.vendorOrderNumber} · {titleCase(o.status)} · {money(o.total)}</Tag></Link>)}
        </div>
      )}
      <div className="chat-messages">
        {showOlder && <Button size="small" type="link" onClick={loadOlder} className="chat-older">Load earlier messages</Button>}
        {items.map((m, i) => <div key={m.id}>
          {(i === 0 || new Date(items[i - 1]!.createdAt).toDateString() !== new Date(m.createdAt).toDateString()) && <div className="chat-day"><span>{dayHeading(m.createdAt)}</span></div>}
          <Bubble m={m} mine={m.senderRole === "vendor"} />
        </div>)}
        <div ref={bottom} />
      </div>
      <footer className="chat-compose">
        {files.length > 0 && <div className="chat-pending">{files.map((f) => <Tag key={f.url} closable onClose={() => setFiles((cur) => cur.filter((x) => x.url !== f.url))} icon={<FiPaperclip />}>{f.name}</Tag>)}</div>}
        <div className="chat-compose-row">
          <input ref={fileInput} type="file" accept={ACCEPT} multiple hidden onChange={(e) => attach(e.target.files)} />
          <Button icon={<FiPaperclip />} loading={uploading} disabled={files.length >= MAX_FILES} onClick={() => fileInput.current?.click()} aria-label="Attach photo or PDF" />
          <Dropdown menu={{ items: QUICK_REPLIES.map((q) => ({ key: q.key, label: q.label })), onClick: ({ key }) => { const q = QUICK_REPLIES.find((x) => x.key === key); if (q) setText((t) => (t.trim() ? `${t.trimEnd()} ${q.text}` : q.text)); } }}>
            <Button icon={<FiZap />} aria-label="Quick replies" title="Quick replies" />
          </Dropdown>
          <Input.TextArea autoSize={{ minRows: 1, maxRows: 5 }} maxLength={2000} value={text} placeholder="Write a reply…  (Enter to send, Shift+Enter for a new line)"
            onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }} />
          <Button type="primary" icon={<FiSend />} disabled={!canSend} loading={send.isPending} onClick={submit}>Send</Button>
        </div>
      </footer>
    </>
  );
}

function Bubble({ m, mine }: { m: ChatMessage; mine: boolean }) {
  return (
    <div className={`chat-bubble-row ${mine ? "mine" : ""}`}>
      <div className="chat-bubble">
        {m.product && <a className="chat-product" href={productHref(m.product)} target="_blank" rel="noreferrer">{m.product.imageUrl ? <img src={m.product.imageUrl} alt="" /> : <FiPackage />}<span>{m.product.name}</span></a>}
        {m.body && <p>{m.body}</p>}
        {m.attachments.length > 0 && (
          <div className="chat-files">
            {m.attachments.map((f) => f.contentType.startsWith("image/")
              ? <a key={f.url} href={f.url} target="_blank" rel="noreferrer noopener"><img src={f.url} alt={f.name} /></a>
              : <a key={f.url} href={f.url} target="_blank" rel="noreferrer noopener" className="customization-doc"><FiFileText /> {f.name}</a>)}
          </div>
        )}
        <small>{timeLabel(m.createdAt)}</small>
      </div>
    </div>
  );
}

