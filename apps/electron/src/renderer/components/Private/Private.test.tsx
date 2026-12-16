import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INCOGNITO_ATTRIBUTE, setIncognitoRoot } from "../../app/incognito";
import { Text } from "../Text";
import { Private, PrivateLead } from "./Private";

describe("incognito redaction", () => {
  it("marks private text and drops the tooltip title of redacted Text", () => {
    const { container } = render(
      <>
        <Private>streaxfit</Private>
        <Text redact title="streaxfit">
          streaxfit
        </Text>
        <Text title="Agents">Agents</Text>
      </>,
    );
    const marked = container.querySelectorAll("[data-private]");
    expect(marked).toHaveLength(2);
    expect(marked[1]?.getAttribute("title")).toBeNull();
    expect(container.querySelector("[title='Agents']")?.hasAttribute("data-private")).toBe(false);
  });

  it("redacts only the leading project of a meta line", () => {
    const { container } = render(
      <p>
        <PrivateLead lead="streaxfit" rest="2h ago · attached" />
      </p>,
    );
    expect(container.textContent).toBe("streaxfit · 2h ago · attached");
    expect(container.querySelector("[data-private]")?.textContent).toBe("streaxfit");
    const { container: bare } = render(
      <p>
        <PrivateLead lead={null} rest="Claude needs you" />
      </p>,
    );
    expect(bare.textContent).toBe("Claude needs you");
  });

  it("toggles the root attribute the redaction styles key on", () => {
    const root = document.createElement("div");
    setIncognitoRoot(true, root);
    expect(root.hasAttribute(INCOGNITO_ATTRIBUTE)).toBe(true);
    setIncognitoRoot(false, root);
    expect(root.hasAttribute(INCOGNITO_ATTRIBUTE)).toBe(false);
  });
});
