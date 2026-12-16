import { View } from "react-native";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import TextField from "@/components/ui/text-field";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { PairingDraft, PairingErrors, PairingField, PairingStatus } from "../../types";
import { PAIR_SCREEN, PAIRING_FIELDS, PAIRING_SUBMIT_LABEL, pairingStatusLine, type PairingFieldsContent } from "../../utils/pair-content";
import { isLoopbackAddress } from "../../utils/pairing";
import createStyles from "./styles";

export type PairingFormProps = {
  draft: PairingDraft;
  errors: PairingErrors;
  message: string | null;
  status: PairingStatus;
  onChange: (field: PairingField, value: string) => void;
  onSubmit: () => void;
  fields?: PairingFieldsContent;
  submitLabel?: string;
  validatingMessage?: string;
};

const PairingForm = ({
  draft,
  errors,
  message,
  status,
  onChange,
  onSubmit,
  fields = PAIRING_FIELDS,
  submitLabel = PAIRING_SUBMIT_LABEL,
  validatingMessage,
}: PairingFormProps) => {
  const { styles } = useThemeStyles(createStyles);
  const busy = status === "validating";
  const line = pairingStatusLine(status, message, validatingMessage);

  return (
    <View style={styles.form}>
      <TextField
        {...fields.url}
        value={draft.url}
        onChangeText={(value) => onChange("url", value)}
        error={errors.url}
        keyboardType="url"
        textContentType="URL"
        returnKeyType="next"
        editable={!busy}
      />
      {!message && isLoopbackAddress(draft.url) ? (
        <Notice tone="warning" title={PAIR_SCREEN.loopbackTitle} message={PAIR_SCREEN.loopback} testID="pairing-loopback" />
      ) : null}
      <TextField
        {...fields.token}
        value={draft.token}
        onChangeText={(value) => onChange("token", value)}
        error={errors.token}
        secret
        textContentType="none"
        autoComplete="off"
        importantForAutofill="no"
        returnKeyType="next"
        editable={!busy}
      />
      <TextField
        {...fields.name}
        value={draft.name}
        onChangeText={(value) => onChange("name", value)}
        error={errors.name}
        autoCapitalize="words"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
        editable={!busy}
      />
      {line ? <Notice tone={line.tone} message={line.message} /> : null}
      <Button label={submitLabel} onPress={onSubmit} loading={busy} stretch />
    </View>
  );
};

export default PairingForm;
