import { useMemo } from "react";

import PillTabs from "@/components/ui/pill-tabs";

export type ChoiceOption = { id: string; label: string };

export type ChoiceTabsProps = {
  options: readonly ChoiceOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  compact?: boolean;
  testID?: string;
};

const ChoiceTabs = ({ options, selectedId, onSelect, compact, testID }: ChoiceTabsProps) => {
  const tabs = useMemo(() => options.map(({ id, label }) => ({ value: id, label })), [options]);
  return <PillTabs options={tabs} value={selectedId ?? ""} onChange={onSelect} compact={compact} testID={testID} />;
};

export default ChoiceTabs;
