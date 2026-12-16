import { transformSync } from "@babel/core";

const directIcons = jest.requireActual<object>("../../../plugins/babel-direct-icons");

const transform = (code: string) =>
  transformSync(code, {
    babelrc: false,
    configFile: false,
    filename: "screen.tsx",
    parserOpts: { plugins: ["typescript", "jsx"] },
    plugins: [directIcons],
  })?.code ?? "";

describe("babel-direct-icons", () => {
  it("imports each icon from its own file", () => {
    expect(transform(`import { XIcon, TrashIcon } from "phosphor-react-native";`).split("\n")).toEqual([
      `import { XIcon } from "phosphor-react-native/src/icons/X";`,
      `import { TrashIcon } from "phosphor-react-native/src/icons/Trash";`,
    ]);
  });

  it("keeps the local name of a renamed import", () => {
    expect(transform(`import { XIcon as Close } from "phosphor-react-native";`)).toBe(`import { XIcon as Close } from "phosphor-react-native/src/icons/X";`);
  });

  it("leaves types as type-only imports, so they never load the barrel", () => {
    expect(transform(`import type { Icon } from "phosphor-react-native";`)).toBe(`import type { Icon } from "phosphor-react-native";`);
    expect(transform(`import { XIcon, type Icon, type IconProps as Props } from "phosphor-react-native";`).split("\n")).toEqual([
      `import type { Icon, IconProps as Props } from "phosphor-react-native";`,
      `import { XIcon } from "phosphor-react-native/src/icons/X";`,
    ]);
  });

  it("leaves other values, namespaces and packages alone", () => {
    for (const code of [
      `import { IconContext } from "phosphor-react-native";`,
      `import * as Phosphor from "phosphor-react-native";`,
      `import { XIcon } from "other-icons";`,
    ]) {
      expect(transform(code)).toBe(code);
    }
    expect(transform(`import { IconContext, XIcon } from "phosphor-react-native";`)).toContain(`import { IconContext } from "phosphor-react-native";`);
  });

  it("finds the icon file where the rewrite points", () => {
    const { XIcon } = jest.requireActual<Record<string, unknown>>("phosphor-react-native/src/icons/X");
    expect(XIcon).toBeDefined();
  });
});
