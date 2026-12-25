import { ProgressBar } from "../../../components/ProgressBar";
import { Text } from "../../../components/Text";
import { useAccountUsage } from "../../../features/overview/hooks/use-plan-limits";
import styles from "./AccountUsage.module.css";

export interface AccountUsageProps {
  accountId: string;
}

/** One Claude account's plan limits, small enough for a menu; asks for them only once it is shown. */
export function AccountUsage({ accountId }: AccountUsageProps) {
  const { items, message } = useAccountUsage(accountId);
  if (message) {
    return (
      <Text variant="caption" color="text-secondary" wrap lines={3}>
        {message}
      </Text>
    );
  }
  return (
    <div className={styles.usage}>
      {items.map((item) => (
        <div key={item.id} className={styles.limit}>
          <div className={styles.line}>
            <Text variant="caption">{item.label}</Text>
            <Text variant="caption" color="text-tertiary" tabular className={styles.reset}>
              {item.reset}
            </Text>
            <Text variant="caption" tabular>
              {item.percent}
            </Text>
          </div>
          <ProgressBar progress={item.progress} tone={item.tone} label={item.label} />
        </div>
      ))}
    </div>
  );
}
