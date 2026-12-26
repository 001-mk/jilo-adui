import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Modal, Space, message } from "../ui";
import { getAuthError } from "../api/auth";
import { agreementApi, type Agreement } from "../api/operations";
import { dateLabel } from "../api/admin";
import { useIsVendor } from "./roles";

/** The agreement text. The API sanitises the HTML when it is published. */
export function AgreementBody({ agreement }: { agreement: Agreement }) {
  return <div className="agreement-body" style={{ maxHeight: "50vh", overflow: "auto", border: "1px solid #eee", borderRadius: 10, padding: 16 }} dangerouslySetInnerHTML={{ __html: agreement.body }} />;
}

export function AcceptAgreement({ agreement, onAccepted }: { agreement: Agreement; onAccepted: () => void }) {
  const [ok, setOk] = useState(false);
  const accept = useMutation({ mutationFn: () => agreementApi.accept(agreement.version), onSuccess: () => { message.success("Thank you. Agreement accepted."); onAccepted(); }, onError: (e) => message.error(getAuthError(e)) });
  return <Space orientation="vertical" style={{ width: "100%" }}>
    {agreement.summary && <Alert type="info" showIcon message="What changed" description={agreement.summary} />}
    <AgreementBody agreement={agreement} />
    <Checkbox checked={ok} onChange={(e) => setOk(e.target.checked)}>I have read and accept the {agreement.title} (version {agreement.version}, published {dateLabel(agreement.publishedAt)}) on behalf of my store.</Checkbox>
    <Button type="primary" disabled={!ok} loading={accept.isPending} onClick={() => accept.mutate()}>Accept</Button>
  </Space>;
}

/** Store owners must accept the current seller agreement before using Seller Hub. */
export default function AgreementGate() {
  const vendor = useIsVendor(); const client = useQueryClient();
  const q = useQuery({ queryKey: ["my-agreement"], queryFn: agreementApi.mine, enabled: vendor, staleTime: 5 * 60_000 });
  const s = q.data;
  if (!vendor || !s?.required || !s.owner || !s.current) return null;
  return <Modal open closable={false} mask={{ closable: false }} keyboard={false} footer={null} width={760} title={`Please accept the updated ${s.current.title}`}>
    <AcceptAgreement agreement={s.current} onAccepted={() => client.invalidateQueries({ queryKey: ["my-agreement"] })} />
  </Modal>;
}
