import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { notificationsApi } from "../src/api/commerce";
import NotificationBell from "../src/components/navbar/NotificationBell";

afterEach(() => {
  cleanup();
  mock.restore();
});

test("the bell loads notifications on demand and closes when a link opens", async () => {
  spyOn(notificationsApi, "unread").mockResolvedValue({ count: 1 });
  const list = spyOn(notificationsApi, "list").mockResolvedValue({
    items: [{ id: "1", type: "order", title: "New order", body: "", link: "/orders", readAt: null, createdAt: "2026-01-01" }],
    total: 1, page: 1, limit: 15, totalPages: 1,
  });
  const read = spyOn(notificationsApi, "read").mockResolvedValue(undefined);
  const view = render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><NotificationBell /></MemoryRouter>
  </QueryClientProvider>);
  const bell = await view.findByLabelText("Notifications, 1 unread");
  expect(list).not.toHaveBeenCalled();
  fireEvent.click(bell);
  expect(bell.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(await view.findByText("New order"));
  expect(bell.getAttribute("aria-expanded")).toBe("false");
  await waitFor(() => expect(read.mock.calls[0]?.[0]).toBe("1"));
});
