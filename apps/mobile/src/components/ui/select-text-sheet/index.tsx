import { CopyIcon } from "phosphor-react-native";

import Button from "../button";
import SelectableText from "../selectable-text";
import Sheet from "../sheet";
import Text from "../text";
import { SELECT_TEXT_COPY } from "./copy";
import { useSelectText } from "./use-select-text";

export { openSelectText, useSelectTextStore, type SelectTextInput } from "./store";

const SelectTextHost = () => {
  const { request, plainText, hasMarkdown, canCopy, dismiss, copyAll, copyMarkdown } = useSelectText();

  return (
    <Sheet
      visible={request !== null}
      onClose={dismiss}
      title={request?.title ?? SELECT_TEXT_COPY.title}
      testID="select-text-sheet"
      footer={
        canCopy && request ? (
          <>
            <Button
              label={SELECT_TEXT_COPY.copyAll}
              icon={CopyIcon}
              variant="primary"
              size="lg"
              stretch
              onPress={() => void copyAll()}
              testID="select-text-copy-all"
            />
            {hasMarkdown ? (
              <Button
                label={SELECT_TEXT_COPY.copyMarkdown}
                variant="secondary"
                size="lg"
                stretch
                onPress={() => void copyMarkdown()}
                testID="select-text-copy-markdown"
              />
            ) : null}
          </>
        ) : undefined
      }
    >
      <Text variant="caption" color="textTertiary">
        {SELECT_TEXT_COPY.hint}
      </Text>
      <SelectableText testID="select-text-value">{plainText}</SelectableText>
    </Sheet>
  );
};

export default SelectTextHost;
