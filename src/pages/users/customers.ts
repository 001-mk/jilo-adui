import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Modal, message } from "../../ui";
import { adminApi, type Customer } from "../../api/admin";
import { getAuthError } from "../../api/auth";

export const fullName = (u: Pick<Customer, "firstName" | "lastName" | "email">) => [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;

/** Suspending signs the customer out everywhere and blocks login. */
export function useCustomerStatus() {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => adminApi.customers.setStatus(id, active ? "active" : "suspended"),
    onSuccess: (u) => { message.success(u.status === "active" ? "Account re-activated" : "Account suspended"); client.invalidateQueries({ queryKey: ["customers"] }); client.invalidateQueries({ queryKey: ["customer", u.id] }); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const toggle = (u: Customer, active: boolean) => (active ? mutation.mutate({ id: u.id, active }) : Modal.confirm({ title: `Suspend ${fullName(u)}?`, content: "They are signed out on every device and cannot log in or place orders until re-activated.", okText: "Suspend", okButtonProps: { danger: true }, onOk: () => mutation.mutateAsync({ id: u.id, active }) }));
  return { toggle, isPending: mutation.isPending };
}
