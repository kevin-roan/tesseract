import { useIncognito } from "../../app/incognito";
import { IconButton, type IconButtonProps } from "../IconButton";
import { INCOGNITO_LABELS } from "./labels";

export type IncognitoButtonProps = Pick<IconButtonProps, "size" | "className">;

export function IncognitoButton(props: IncognitoButtonProps) {
  const { on, toggle } = useIncognito();
  return <IconButton {...props} icon="incognito" label={on ? INCOGNITO_LABELS.on : INCOGNITO_LABELS.off} toggle checked={on} onClick={toggle} />;
}
