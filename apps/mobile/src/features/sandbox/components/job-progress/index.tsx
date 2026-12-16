import Progress from "@/components/ui/progress";
import Spinner from "@/components/ui/spinner";
import type { Tone } from "@/lib/tone";

export type JobProgressProps = {
  /** Null while the job reports no progress. */
  value: number | null;
  label: string;
  tone?: Tone;
};

const JobProgress = ({ value, label, tone }: JobProgressProps) =>
  value === null ? <Spinner label={label} /> : <Progress value={value} label={label} tone={tone} />;

export default JobProgress;
