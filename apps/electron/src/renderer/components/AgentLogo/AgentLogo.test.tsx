import { AGENT_KINDS } from "@tesseract/protocol";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProviderMark } from "../ProviderMark";
import { AgentLogo } from "./AgentLogo";

describe("AgentLogo", () => {
  it("draws a different mark for every agent", () => {
    const marks = AGENT_KINDS.map((agent) => render(<AgentLogo agent={agent} size={14} />).container.querySelector("svg")!);
    expect(new Set(marks.map((mark) => mark.innerHTML)).size).toBe(AGENT_KINDS.length);
    marks.forEach((mark, index) => {
      expect(mark.querySelector("path")).toBeTruthy();
      expect(mark.classList.contains(AGENT_KINDS[index]!)).toBe(true);
      expect(mark.getAttribute("width")).toBe("14");
      expect(mark.getAttribute("aria-hidden")).toBe("true");
    });
  });

  it("adds the accent color to a provider that has one", () => {
    const accent = (accentColor: string | null) => render(<ProviderMark provider={{ agent: "codex", accentColor }} />).container.querySelector("[data-accent]");
    expect(accent("#7c5cff")?.getAttribute("data-accent")).toBe("#7c5cff");
    expect(accent(null)).toBeNull();
  });
});
