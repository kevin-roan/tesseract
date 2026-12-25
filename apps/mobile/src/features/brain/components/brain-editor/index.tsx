import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { FolderSimpleIcon } from "phosphor-react-native";
import { LIMITS } from "@tesseract/protocol";

import Card from "@/components/ui/card";
import Row from "@/components/ui/row";
import TextField from "@/components/ui/text-field";
import PickerRow from "@/features/sandbox/components/picker-row";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { BrainEditorState } from "../../hooks/use-brain-editor";
import { BRAIN_EDITOR_COPY } from "../../utils/content";

export type BrainEditorProps = {
  editor: BrainEditorState;
  saving: boolean;
  /** Above the fields, e.g. that the context changed elsewhere. */
  notice?: ReactNode;
};

const createStyles = ({ spacing, gutter, maxContentWidth }: Theme) =>
  StyleSheet.create({
    root: { flex: 1, width: "100%", maxWidth: maxContentWidth, alignSelf: "center", gap: spacing.md, paddingHorizontal: gutter, paddingBottom: spacing.sm },
  });

/** Fills the screen above the keyboard; the text scrolls inside its own field, so the caret stays in view. */
const BrainEditor = ({ editor, saving, notice }: BrainEditorProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { fields, project } = editor;
  return (
    <View style={styles.root} testID="brain-editor">
      {notice}
      <TextField
        accessibilityLabel={BRAIN_EDITOR_COPY.title}
        placeholder={BRAIN_EDITOR_COPY.titlePlaceholder}
        value={fields.title}
        onChangeText={editor.setTitle}
        maxLength={LIMITS.maxNameLength}
        autoCapitalize="sentences"
        editable={!saving}
        testID="brain-editor-title"
      />
      <Card padded={false}>
        {project.locked || saving ? (
          <Row
            title={BRAIN_EDITOR_COPY.project}
            subtitle={project.locked ? BRAIN_EDITOR_COPY.projectLocked : undefined}
            icon={FolderSimpleIcon}
            value={project.options.find(({ id }) => id === project.id)?.label ?? project.id}
            testID="brain-editor-project"
          />
        ) : (
          <PickerRow
            label={BRAIN_EDITOR_COPY.project}
            icon={FolderSimpleIcon}
            options={project.options}
            selectedId={project.id}
            onSelect={project.select}
            testID="brain-editor-project"
          />
        )}
      </Card>
      <TextField
        fill
        multiline
        accessibilityLabel={BRAIN_EDITOR_COPY.content}
        placeholder={BRAIN_EDITOR_COPY.contentPlaceholder}
        value={fields.content}
        onChangeText={editor.setContent}
        maxLength={LIMITS.maxBrainContentLength}
        autoCapitalize="sentences"
        autoCorrect
        editable={!saving}
        testID="brain-editor-content"
      />
    </View>
  );
};

export default BrainEditor;
