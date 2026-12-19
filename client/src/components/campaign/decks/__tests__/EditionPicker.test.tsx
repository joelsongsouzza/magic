import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { EditionPicker } from "../EditionPicker";

afterEach(cleanup);

it("filters by edition name or code, selects with Enter and clears from the list", () => {
  const editions = [{ code: "LRW", name: "Lorwyn" }, { code: "ZNR", name: "Zendikar Rising" }];
  const change = vi.fn();
  render(<EditionPicker editions={editions} value="ZNR" onChange={change} />);
  const input = screen.getByRole("combobox", { name: "Edition" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "orWyn" } });
  expect(screen.getAllByRole("option")).toHaveLength(1);
  expect(screen.getByRole("option")).toHaveTextContent("LRW — Lorwyn");
  fireEvent.change(input, { target: { value: "lrw" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(change).toHaveBeenCalledWith("LRW");
  fireEvent.click(input);
  fireEvent.click(screen.getByRole("option", { name: "All editions" }));
  expect(change).toHaveBeenLastCalledWith("");
});
