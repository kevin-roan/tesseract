import { ProgressBar } from "../../components/ProgressBar";
import { Section } from "../../components/Section";
import { Text } from "../../components/Text";
import { PLAN_LIMIT_LABELS as L } from "../../features/overview/labels";
import type { AccountPlanLimits, PlanLimitItem } from "../../features/overview/plan-limits";
import styles from "./Overview.module.css";

export interface PlanLimitsProps {
  accounts: readonly AccountPlanLimits[];
}

export function PlanLimits({ accounts }: PlanLimitsProps) {
  if (accounts.length === 0) return null;
  return (
    <Section title={L.title} variant="overview" className={styles.section}>
      <div className={styles.limitAccounts}>
        {accounts.map((account) => (
          <div key={account.accountId} className={styles.limitCard}>
            {accounts.length > 1 ? (
              <Text variant="label" color="text-secondary" redact>
                {account.name}
              </Text>
            ) : null}
            <div className={styles.limitGrid}>
              {account.items.map((item) => (
                <PlanLimit key={item.id} item={item} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

export interface PlanLimitProps {
  item: PlanLimitItem;
}

export function PlanLimit({ item }: PlanLimitProps) {
  return (
    <div className={styles.limit}>
      <div className={styles.limitLine}>
        <Text className={styles.grow}>{item.label}</Text>
        <Text tabular>{item.percent}</Text>
      </div>
      <ProgressBar progress={item.progress} tone={item.tone} label={item.label} />
      <Text variant="caption" color="text-tertiary" tabular>
        {item.reset}
      </Text>
    </div>
  );
}
