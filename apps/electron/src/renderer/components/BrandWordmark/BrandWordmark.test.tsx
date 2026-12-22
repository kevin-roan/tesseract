import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BrandWordmark } from "./BrandWordmark";

describe("BrandWordmark", () => {
  it("renders the given name with the caller's class", () => {
    render(<BrandWordmark name="Acme" className="custom" />);
    const wordmark = screen.getByText("Acme");
    expect(wordmark.className).toContain("wordmark");
    expect(wordmark.className).toContain("custom");
  });
});
