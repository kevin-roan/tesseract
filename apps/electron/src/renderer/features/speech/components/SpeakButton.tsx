import { IconButton } from "../../../components/IconButton";
import { useReplySpeech } from "../hooks/use-reply-speech";

export interface SpeakButtonProps {
  /** The run the reply belongs to. */
  id: string;
  text: string;
  className?: string;
}

export function SpeakButton({ id, text, className }: SpeakButtonProps) {
  const { icon, label, active, disabled, toggle } = useReplySpeech(id, text);
  return <IconButton icon={icon} label={label} size={24} checked={active} disabled={disabled} className={className} onClick={toggle} />;
}
