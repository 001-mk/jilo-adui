import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { message } from "../src/ui";
import { vendorApi } from "../src/api/admin";
import { siteApi } from "../src/api/operations";
import { CollectionsEditor } from "../src/pages/site/LayoutSettings";

afterEach(() => { cleanup(); mock.restore(); });

test("category themes preserve other pages when edited or reset", async () => {
  spyOn(message, "success").mockReturnValue(Object.assign(() => {}, { then: () => {} }));
  spyOn(vendorApi, "categories").mockResolvedValue([]);
  const save = spyOn(siteApi, "saveCollections").mockResolvedValue({} as Awaited<ReturnType<typeof siteApi.saveCollections>>);
  const store = configureStore({ reducer: () => ({ auth_slice: { value: { permissions: [] } } }) });
  const other = { key: "department:painting", theme: "berry" as const };
  const view = render(<Provider store={store}><QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><CollectionsEditor value={{ newArrivals: { theme: "ocean" }, bestSellers: { theme: "gold" }, categoryPages: [other] }} /></MemoryRouter>
  </QueryClientProvider></Provider>);
  fireEvent.click(view.getAllByText("Forest")[0]);
  fireEvent.change(view.getByLabelText("Page title"), { target: { value: "Discover" } });
  const select = view.getByLabelText("Category page");
  const choose = (name: string) => {
    fireEvent.change(select, { target: { value: name } });
    fireEvent.keyDown(select, { key: "Enter" });
  };
  choose("Painting");
  expect(view.getAllByText("Berry")[0].getAttribute("aria-checked")).toBe("true");
  choose("Categories");
  expect(view.getByDisplayValue("Discover")).toBeTruthy();
  fireEvent.submit(view.getByText("Save pages").closest("form")!);
  await waitFor(() => expect(save.mock.calls[0]?.[0].categoryPages).toEqual([other, { key: "directory", theme: "forest", title: "Discover" }]));
  fireEvent.click(view.getByText("Restore default header"));
  await waitFor(() => expect(view.getByText("Save pages").closest("button")?.disabled).toBe(false));
  fireEvent.submit(view.getByText("Save pages").closest("form")!);
  await waitFor(() => expect(save.mock.calls[1]?.[0].categoryPages).toEqual([other]));
});
