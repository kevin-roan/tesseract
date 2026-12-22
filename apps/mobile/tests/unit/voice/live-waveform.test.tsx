import { render } from "@testing-library/react-native";

import LiveWaveform from "@/features/voice/components/live-waveform";
import { barHeight, barOpacity, smoothLevels } from "@/features/voice/utils/levels";

describe("live waveform helpers", () => {
  it("blends each level with its neighbours", () => {
    expect(smoothLevels([0, 1, 0])).toEqual([0.25, 0.5, 0.25]);
  });

  it("keeps bars between a resting dot and the full height", () => {
    expect(barHeight(0, 32)).toBe(4);
    expect(barHeight(0.5, 32)).toBe(16);
    expect(barHeight(2, 32)).toBe(32);
  });

  it("fades older bars toward the left", () => {
    const opacities = Array.from({ length: 32 }, (_, index) => barOpacity(index, 32));
    expect(opacities[0]).toBeLessThan(0.05);
    expect(opacities[31]).toBe(1);
    expect([...opacities].sort((a, b) => a - b)).toEqual(opacities);
  });
});

describe("<LiveWaveform />", () => {
  it("draws one hidden bar per level", async () => {
    const { toJSON } = await render(<LiveWaveform levels={[0.1, 0.5, 0.9]} />);
    const tree = toJSON();
    expect(tree).not.toBeNull();
    expect(Array.isArray(tree) ? null : tree?.children).toHaveLength(3);
  });
});
