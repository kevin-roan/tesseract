import type { Provider } from "@tesseract/protocol";
import { motion } from "motion/react";
import { AgentLogo } from "../../../components/AgentLogo";
import { Text } from "../../../components/Text";
import { rise } from "../../../theme/motion";
import { HERO_LOGO_SIZE } from "../shared/constants";
import styles from "./ProviderHero.module.css";

export interface ProviderHeroProps {
  provider: Provider | null;
}

export function ProviderHero({ provider }: ProviderHeroProps) {
  return (
    <div className={styles.hero}>
      {provider ? (
        <motion.div key={provider.id} className={styles.provider} data-provider={provider.id} variants={rise} initial="initial" animate="animate">
          <AgentLogo agent={provider.agent} size={HERO_LOGO_SIZE} />
          <Text variant="display">{provider.name}</Text>
        </motion.div>
      ) : null}
    </div>
  );
}
