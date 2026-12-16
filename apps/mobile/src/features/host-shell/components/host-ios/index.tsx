import Button from "@/components/ui/button";
import Chip from "@/components/ui/chip";
import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";

import type { HostIosState } from "../../hooks/use-host-ios";
import { IOS_COPY, IOS_ICONS, STREAM_COPY } from "../../utils/content";
import { menuItems } from "../../utils/menu";
import { simMeta, simStateLabel, simTone } from "../../utils/ios";
import DeviceCard from "../device-card";
import LocalLinkCard from "../local-link-card";

export type HostIosProps = {
  ios: HostIosState;
};

const HostIos = ({ ios }: HostIosProps) => {
  const { status, device } = ios;
  const live = ios.canShutdown || ios.canKill;

  return (
    <ListSection title={IOS_COPY.title} variant="plain" loading={ios.loading} testID="host-ios">
      {ios.error ? <Notice tone="danger" message={ios.error} actionLabel={IOS_COPY.retry} onAction={ios.refresh} /> : null}
      {ios.unavailable ? <Notice tone="warning" title={ios.unavailable.title} message={ios.unavailable.message} /> : null}
      {status?.available ? (
        <DeviceCard
          icon={IOS_ICONS.simulator}
          title={device?.name ?? IOS_COPY.noDevice}
          subtitle={[IOS_COPY.simulator, status.xcode].filter(Boolean).join(" · ")}
          meta={device ? simMeta(device) : undefined}
          badge={device ? { label: simStateLabel(device.state), tone: simTone(device.state) } : undefined}
          error={device?.error}
          note={[ios.blocked, device ? null : IOS_COPY.noDevices].filter(Boolean).join("\n")}
        >
          <Chip
            label={device?.name ?? IOS_COPY.noDevice}
            icon={IOS_ICONS.device}
            disabled={ios.devicePicker.options.length === 0}
            onPress={ios.devicePicker.open}
          />
          {live ? null : (
            <Button
              label={IOS_COPY.boot}
              icon={IOS_ICONS.boot}
              size="sm"
              loading={ios.booting}
              disabled={!ios.canBoot}
              onPress={ios.boot}
              testID="host-ios-boot"
            />
          )}
          {ios.canShutdown ? (
            <Button
              label={IOS_COPY.shutdown}
              icon={IOS_ICONS.shutdown}
              variant="danger"
              size="sm"
              loading={ios.shuttingDown}
              onPress={ios.shutdown}
              testID="host-ios-shutdown"
            />
          ) : null}
          {ios.canKill ? (
            <Button
              label={IOS_COPY.forceKill}
              icon={IOS_ICONS.forceKill}
              variant="danger"
              size="sm"
              loading={ios.killing}
              onPress={ios.kill}
              testID="host-ios-kill"
            />
          ) : null}
          <Button
            label={STREAM_COPY.open}
            icon={IOS_ICONS.settings}
            variant="secondary"
            size="sm"
            onPress={ios.openStreamSettings}
            testID="host-ios-stream-settings"
          />
          {ios.canOpen ? (
            <Button
              label={IOS_COPY.openScreen}
              icon={IOS_ICONS.open}
              variant="secondary"
              size="sm"
              onPress={ios.openScreen}
              testID="host-ios-open"
            />
          ) : null}
        </DeviceCard>
      ) : null}
      {ios.localLink ? <LocalLinkCard kind="ios" link={ios.localLink} /> : null}
      <Menu
        visible={ios.devicePicker.visible}
        title={IOS_COPY.deviceSheetTitle}
        items={menuItems(ios.devicePicker.options, device?.udid ?? null)}
        onSelect={ios.devicePicker.select}
        onClose={ios.devicePicker.close}
        footnote={IOS_COPY.deviceFootnote}
      />
    </ListSection>
  );
};

export default HostIos;
