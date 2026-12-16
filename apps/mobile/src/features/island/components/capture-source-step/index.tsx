import ListSection from "@/components/ui/list-section";
import Row from "@/components/ui/row";

import type { CaptureOption, CaptureSource } from "../../types";
import { CAPTURE_ICONS } from "../../utils/icons";

export type CaptureSourceStepProps = {
  options: CaptureOption[];
  disabled?: boolean;
  onSelect: (source: CaptureSource) => void;
};

const CaptureSourceStep = ({ options, disabled = false, onSelect }: CaptureSourceStepProps) => (
  <ListSection>
    {options.map((option) => (
      <Row
        key={option.id}
        icon={CAPTURE_ICONS[option.id]}
        title={option.label}
        subtitle={option.description}
        subtitleLines={2}
        disabled={disabled}
        onPress={() => onSelect(option.id)}
        accessibilityLabel={option.label}
        accessibilityHint={option.description}
        testID={`capture-source-${option.id}`}
      />
    ))}
  </ListSection>
);

export default CaptureSourceStep;
