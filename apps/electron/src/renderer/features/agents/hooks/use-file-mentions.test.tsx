import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { createQueryClient } from "../../../app/query-client";
import "../../../fixtures/registry";
import { FILE_MENTION_LABELS } from "../labels";
import { useFileMentions } from "./use-file-mentions";

function setup(projectId: string | null) {
  const queryClient = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  return renderHook(() => useFileMentions(projectId), { wrapper }).result;
}

describe("useFileMentions", () => {
  it("searches the project's files while a mention is typed", async () => {
    const result = setup("tesseract");
    expect(result.current.paths).toEqual([]);
    act(() => result.current.search(""));
    await waitFor(() => expect(result.current.paths).toContain("README.md"));
    act(() => result.current.search("routes"));
    await waitFor(() => expect(result.current.paths).toEqual(["src/app/routes.tsx"]));
    expect(result.current.message).toBeNull();
  });

  it("says so without a project", () => {
    expect(setup("").current.message).toBe(FILE_MENTION_LABELS.noProject);
  });
});
