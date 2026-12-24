import { View } from "react-native";
import { CheckIcon, ProhibitIcon } from "phosphor-react-native";

import ListSection from "@/components/ui/list-section";
import Pressable from "@/components/ui/pressable";
import SecretForm from "@/features/settings/components/secret-form";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { ProviderIdentityState } from "../../hooks/use-provider-identity";
import { ACCENT_INK } from "../../utils/constants";
import { PROVIDER_COPY } from "../../utils/content";
import createStyles from "./styles";

const ProviderIdentity = ({ name, accent }: ProviderIdentityState) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <>
      <SecretForm
        secret={false}
        label={PROVIDER_COPY.name}
        value={name.value}
        onChange={name.onChange}
        saveLabel={PROVIDER_COPY.nameSave}
        onSave={name.save}
        saving={name.saving}
        removeLabel={PROVIDER_COPY.envRemove}
        testID="provider-name"
      />
      <ListSection title={PROVIDER_COPY.accent}>
        <View style={styles.swatches} accessibilityRole="radiogroup">
          {[null, ...accent.options].map((color) => {
            const selected = color === accent.value;
            return (
              <Pressable
                key={color ?? "none"}
                accessibilityRole="radio"
                accessibilityLabel={color ? PROVIDER_COPY.accentOption(color) : PROVIDER_COPY.accentNone}
                accessibilityState={{ checked: selected, disabled: accent.disabled }}
                disabled={accent.disabled}
                onPress={() => accent.select(color)}
                style={styles.target}
                testID={`provider-accent-${color ?? "none"}`}
              >
                <View style={[styles.swatch, color ? { backgroundColor: color } : null]}>
                  {selected ? (
                    <CheckIcon size={IconSize.sm} color={color ? ACCENT_INK : theme.colors.text} />
                  ) : color ? null : (
                    <ProhibitIcon size={IconSize.sm} color={theme.colors.textTertiary} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ListSection>
    </>
  );
};

export default ProviderIdentity;
