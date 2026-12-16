const PACKAGE = "phosphor-react-native";
const SUFFIX = "Icon";
const iconNamePattern = /^[A-Z][A-Za-z]*Icon$/;

/** Imports each phosphor icon from its own file: the package barrel evaluates about 3000 modules at startup. */
module.exports = function directIcons({ types: t }) {
  const isIcon = (specifier) =>
    t.isImportSpecifier(specifier) && specifier.importKind !== "type" && iconNamePattern.test(specifier.imported.name ?? "");

  const directImport = (specifier) =>
    t.importDeclaration([specifier], t.stringLiteral(`${PACKAGE}/src/icons/${specifier.imported.name.slice(0, -SUFFIX.length)}`));

  return {
    name: "direct-icons",
    visitor: {
      Program(path) {
        for (const statement of path.get("body")) {
          if (!statement.isImportDeclaration() || statement.node.source.value !== PACKAGE || statement.node.importKind === "type") continue;
          const icons = statement.node.specifiers.filter(isIcon);
          if (icons.length === 0) continue;
          const rest = statement.node.specifiers.filter((specifier) => !isIcon(specifier));
          const types = rest.length > 0 ? [t.importDeclaration(rest, t.stringLiteral(PACKAGE))] : [];
          if (types.length > 0 && rest.every((specifier) => specifier.importKind === "type")) types[0].importKind = "type";
          for (const specifier of rest) if (types[0]?.importKind === "type") specifier.importKind = null;
          statement.replaceWithMultiple([...types, ...icons.map(directImport)]);
        }
      },
    },
  };
};
