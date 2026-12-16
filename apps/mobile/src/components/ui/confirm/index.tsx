import Button from "../button";
import Notice from "../notice";
import Sheet from "../sheet";
import Text from "../text";

export type ConfirmProps = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
};

const Confirm = ({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  error,
  onConfirm,
  onCancel,
  testID,
}: ConfirmProps) => (
  <Sheet
    visible={visible}
    onClose={onCancel}
    title={title}
    testID={testID}
    footer={
      <>
        <Button label={confirmLabel} variant={destructive ? "danger" : "primary"} size="lg" stretch loading={loading} onPress={onConfirm} />
        <Button label={cancelLabel} variant="ghost" size="lg" stretch disabled={loading} onPress={onCancel} />
      </>
    }
  >
    <Text color="textSecondary">{message}</Text>
    {error ? <Notice tone="danger" message={error} /> : null}
  </Sheet>
);

export default Confirm;
