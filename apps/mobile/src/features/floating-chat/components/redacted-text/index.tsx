import Text, { type TextProps } from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { FLOATING_CHAT_COPY } from "../../utils/constants";
import createStyles from "./styles";

export type RedactedTextProps = TextProps & { redacted: boolean };

/** Text that turns into a solid bar in incognito, keeping its place in the layout. */
const RedactedText = ({ redacted, style, ...rest }: RedactedTextProps) => {
  const { styles } = useThemeStyles(createStyles);
  return <Text {...rest} accessibilityLabel={redacted ? FLOATING_CHAT_COPY.hidden : rest.accessibilityLabel} style={[style, redacted && styles.bar]} />;
};

export default RedactedText;
