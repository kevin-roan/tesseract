import { DEFAULT_THEME } from "@tesseract/protocol/themes";
import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import Markdown from "@/components/markdown";
import { resolveFace } from "@/components/markdown/faces";
import { colorsFor } from "@/theme";

const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);

describe("<Markdown />", () => {
  it("draws text in the app's faces and colors", async () => {
    await render(
      <Markdown color="bubbleAssistantText">
        {"# Plan\n\nPlain **bold** and *soft* with `code` and [docs](https://example.com).\n\n- one\n- two"}
      </Markdown>,
    );

    expect(styleOf("Plan").fontFamily).toBe("Inter_500Medium");
    expect(styleOf("Plain ")).toMatchObject({ fontFamily: "Inter_400Regular", color: colorsFor(DEFAULT_THEME.light).bubbleAssistantText });
    expect(styleOf("bold").fontFamily).toBe("Inter_600SemiBold");
    expect(styleOf("soft").fontFamily).toBe("Inter_400Regular_Italic");
    expect(styleOf("code")).toMatchObject({ fontFamily: "GeistMono_400Regular", backgroundColor: colorsFor(DEFAULT_THEME.light).codeBackground });
    expect(styleOf("docs")).toMatchObject({ color: colorsFor(DEFAULT_THEME.light).accentStrong, textDecorationLine: "none" });
    expect(screen.getByText("one")).toBeOnTheScreen();
    expect(screen.getByText("two")).toBeOnTheScreen();
  });

  it("renders a fenced code block in the code face, labelled with its language", async () => {
    await render(<Markdown>{"```ts\nconst a = 1;\n```"}</Markdown>);
    expect(styleOf("const a = 1;").fontFamily).toBe("GeistMono_400Regular");
    expect(screen.getByText("ts")).toBeOnTheScreen();
  });
});

describe("resolveFace", () => {
  it("combines weight and slant into one registered face", () => {
    const body = { fontFamily: "Inter_400Regular" };
    expect(resolveFace({ ...body, fontWeight: "600", fontStyle: "italic" })).toEqual({ fontFamily: "Inter_400Regular_Italic" });
    expect(resolveFace({ ...body, fontWeight: "600" })).toEqual({ fontFamily: "Inter_600SemiBold" });
    expect(resolveFace({ fontFamily: "Inter_500Medium", fontWeight: "700" })).toMatchObject({ fontFamily: "Inter_600SemiBold" });
    expect(resolveFace({ fontFamily: "Unknown", fontWeight: "700" })).toEqual({ fontFamily: "Unknown", fontWeight: "700" });
  });
});
