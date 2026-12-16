import { View } from "react-native";

import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { HostStreamState } from "../../hooks/use-host-stream";
import { STREAM_COPY } from "../../utils/content";
import { menuItems } from "../../utils/menu";
import StepperRow from "../stepper-row";
import createStyles from "./styles";

export type HostStreamProps = {
  stream: HostStreamState;
};

const HostStream = ({ stream }: HostStreamProps) => {
  const { styles } = useThemeStyles(createStyles);

  return (
    <View style={styles.stack} testID="host-stream">
      {stream.error ? <Notice tone="danger" message={stream.error} actionLabel={STREAM_COPY.retry} onAction={stream.refresh} /> : null}
      {stream.saved ? <Notice tone="success" message={STREAM_COPY.saved} /> : null}
      {stream.ready ? (
        <>
          {stream.device ? (
            <ListSection title={STREAM_COPY.deviceGroup}>
              <Row
                title={STREAM_COPY.device}
                subtitle={STREAM_COPY.deviceDetail}
                value={stream.device.label}
                chevron
                subtitleLines={2}
                onPress={stream.device.open}
                testID="stream-device"
              />
            </ListSection>
          ) : null}
          <ListSection title={STREAM_COPY.videoGroup} footnote={stream.footnote}>
            <Row
              title={STREAM_COPY.encoding}
              subtitle={STREAM_COPY.encodingDetail}
              value={stream.encoding.label}
              chevron
              onPress={stream.encoding.open}
              testID="stream-encoding"
            />
            <StepperRow title={STREAM_COPY.bitRate} subtitle={STREAM_COPY.bitRateDetail} {...stream.bitRate} />
            <StepperRow title={STREAM_COPY.maxFps} subtitle={STREAM_COPY.maxFpsDetail} {...stream.maxFps} />
            <Row
              title={STREAM_COPY.maxSize}
              subtitle={STREAM_COPY.maxSizeDetail}
              value={stream.maxSize.label}
              chevron
              onPress={stream.maxSize.open}
              testID="stream-max-size"
            />
            <StepperRow
              title={STREAM_COPY.keyFrameInterval}
              subtitle={STREAM_COPY.keyFrameIntervalDetail}
              {...stream.keyFrameInterval}
             
            />
            <StepperRow title={STREAM_COPY.jpegQuality} subtitle={STREAM_COPY.jpegQualityDetail} {...stream.jpegQuality} />
          </ListSection>
        </>
      ) : null}
      <Menu
        visible={stream.sheet.visible}
        title={stream.sheet.title}
        items={menuItems(stream.sheet.options, stream.sheet.selectedId)}
        onSelect={stream.sheet.select}
        onClose={stream.sheet.close}
        footnote={stream.sheet.footnote}
      />
    </View>
  );
};

export default HostStream;
