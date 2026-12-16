import PillTabs from "@/components/ui/pill-tabs";

import type { useRange } from "../../hooks/use-range";

export type RangeTabsProps = { range: ReturnType<typeof useRange> };

const RangeTabs = ({ range }: RangeTabsProps) => (
  <PillTabs options={range.options} value={String(range.days)} onChange={range.select} testID="analytics-range" />
);

export default RangeTabs;
