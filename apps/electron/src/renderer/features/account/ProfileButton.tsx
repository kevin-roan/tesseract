import { Avatar } from "../../components/Avatar";
import { IconButton } from "../../components/IconButton";
import { useProfile } from "./hooks/use-profile";
import { PROFILE_LABELS } from "./labels";
import styles from "./ProfileButton.module.css";

export interface ProfileButtonProps {
  onClick(): void;
}

export function ProfileButton({ onClick }: ProfileButtonProps) {
  const profile = useProfile();
  if (!profile) return <IconButton icon="assignee" label={PROFILE_LABELS.signedOut} onClick={onClick} />;
  return (
    <button type="button" className={styles.button} aria-label={PROFILE_LABELS.open(profile.name)} onClick={onClick}>
      <Avatar name={profile.name} src={profile.photo} />
    </button>
  );
}
