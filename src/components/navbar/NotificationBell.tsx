import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Empty, List, Popover, Spin, Tooltip } from "../../ui";
import { FiBell, FiCheckCircle } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { dateLabel } from "../../api/admin";
import { notificationsApi, type AppNotification } from "../../api/commerce";

/** In-app notifications (returns, questions, new orders, low stock…). Polls the unread count every minute. */
export default function NotificationBell() {
  const client = useQueryClient(); const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const unread = useQuery({ queryKey: ["notifications", "unread"], queryFn: notificationsApi.unread, refetchInterval: 60_000 });
  const list = useQuery({ queryKey: ["notifications", "list"], queryFn: () => notificationsApi.list(), enabled: isOpen });
  const refresh = () => client.invalidateQueries({ queryKey: ["notifications"] });
  const read = useMutation({ mutationFn: notificationsApi.read, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: notificationsApi.readAll, onSuccess: refresh });
  const open = (n: AppNotification) => {
    if (!n.readAt) read.mutate(n.id);
    if (n.link?.startsWith("/")) {
      setIsOpen(false);
      navigate(n.link);
    }
  };
  const count = unread.data?.count ?? 0;
  const content = <div style={{ width: 340, maxWidth: "80vw" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
      <strong>Notifications</strong>
      {count > 0 && <Button size="small" type="link" icon={<FiCheckCircle />} loading={readAll.isPending} onClick={() => readAll.mutate()}>Mark all read</Button>}
    </div>
    {list.isFetching && !list.data ? <Spin /> : list.isError && !list.data ? (
      <div role="alert">Couldn’t load notifications. <Button size="small" onClick={() => void list.refetch()}>Retry</Button></div>
    ) : <List<AppNotification> size="small" dataSource={list.data?.items ?? []} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="You're all caught up" /> }} style={{ maxHeight: 420, overflowY: "auto" }}
      renderItem={(n) => <List.Item onClick={() => open(n)} style={{ cursor: n.link ? "pointer" : "default", opacity: n.readAt ? 0.6 : 1, alignItems: "flex-start" }}>
        <div><div style={{ fontWeight: n.readAt ? 400 : 600 }}>{n.title}</div>{n.body && <div className="modal-copy" style={{ fontSize: 12 }}>{n.body}</div>}<small className="modal-copy">{dateLabel(n.createdAt, true)}</small></div>
      </List.Item>} />}
  </div>;
  return <Tooltip title="Notifications">
    <Badge count={count} size="small" overflowCount={99}>
      <Popover placement="bottomRight" content={content} open={isOpen} onOpenChange={setIsOpen}>
        <Button type="default" shape="circle" icon={<FiBell />} aria-label={`Notifications${count ? `, ${count} unread` : ""}`} />
      </Popover>
    </Badge>
  </Tooltip>;
}
