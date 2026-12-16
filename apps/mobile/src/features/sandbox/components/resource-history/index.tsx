import ChartLegend from "@/components/chart-legend";
import TimeSeriesChart from "@/components/time-series-chart";
import Card from "@/components/ui/card";
import ListSection from "@/components/ui/list-section";
import PillTabs from "@/components/ui/pill-tabs";

import { useResourceHistory } from "../../hooks/use-resource-history";

/** CPU, memory and disk usage over the last few minutes, as a share of capacity. */
const ResourceHistory = () => {
  const history = useResourceHistory();
  return (
    <ListSection title={history.title} footnote={history.subtitle} variant="plain" testID="resource-history">
      <PillTabs options={history.ranges} value={history.range} onChange={history.setRange} testID="resource-range" />
      <Card>
        <ChartLegend items={history.legend} onToggle={history.toggleSeries} />
        <TimeSeriesChart
          series={history.series}
          start={history.start}
          end={history.end}
          threshold={history.threshold}
          endLabel={history.endLabel}
          emptyLabel={history.emptyLabel}
          accessibilityLabel={history.summary}
        />
      </Card>
    </ListSection>
  );
};

export default ResourceHistory;
