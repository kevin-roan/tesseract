import Button from "@/components/ui/button";
import Chip from "@/components/ui/chip";
import ListSection from "@/components/ui/list-section";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";
import { stateLabel } from "@/features/sandbox/utils/states";

import type { HostAndroidState } from "../../hooks/use-host-android";
import { deviceLabel, deviceMeta, emulatorMeta, emulatorTone, linkBadge } from "../../utils/android";
import { ANDROID_COPY, ANDROID_ICONS, STREAM_COPY } from "../../utils/content";
import { menuItems } from "../../utils/menu";
import DeviceCard from "../device-card";
import LocalLinkCard from "../local-link-card";

export type HostAndroidProps = {
  android: HostAndroidState;
};

const HostAndroid = ({ android }: HostAndroidProps) => {
  const { status } = android;
  const emulator = status?.emulator;
  const link = status?.link;
  const linkButton =
    android.linkedToActive || !android.linkable ? null : (
      <Button
        label={android.sandboxName ? `${ANDROID_COPY.link}: ${android.sandboxName}` : ANDROID_COPY.link}
        icon={ANDROID_ICONS.link}
        size="sm"
        loading={android.linking}
        disabled={!android.canLink || android.linkBlocked !== null}
        onPress={android.link}
      />
    );

  return (
    <ListSection title={ANDROID_COPY.title} variant="plain" loading={android.loading} testID="host-android">
      {android.error ? <Notice tone="danger" message={android.error} actionLabel={ANDROID_COPY.retry} onAction={android.refresh} /> : null}
      {status && !status.available ? <Notice tone="warning" message={status.reason ?? ANDROID_COPY.unavailable} /> : null}
      {android.isolationNotice ? (
        <Notice tone="warning" title={android.isolationNotice.title} message={android.isolationNotice.message} />
      ) : null}
      {status && emulator ? (
        <DeviceCard
          icon={ANDROID_ICONS.emulator}
          title={emulator.avd ?? android.avd ?? ANDROID_COPY.noAvd}
          subtitle={ANDROID_COPY.emulator}
          meta={emulatorMeta(emulator)}
          badge={{ label: stateLabel(emulator.state), tone: emulatorTone(emulator.state) }}
          error={emulator.error}
        >
          {android.canStop ? (
            <Button label={ANDROID_COPY.stop} icon={ANDROID_ICONS.stop} variant="danger" size="sm" loading={android.stopping} onPress={android.stop} />
          ) : (
            <>
              <Chip
                label={android.avd ?? ANDROID_COPY.noAvd}
                icon={ANDROID_ICONS.emulator}
                disabled={!status.available || android.avdPicker.options.length === 0}
                onPress={android.avdPicker.open}
              />
              <Button
                label={ANDROID_COPY.start}
                icon={ANDROID_ICONS.start}
                size="sm"
                loading={android.starting}
                disabled={!android.canStart}
                onPress={android.start}
              />
            </>
          )}
          {android.canKill ? (
            <Button
              label={ANDROID_COPY.forceKill}
              icon={ANDROID_ICONS.forceKill}
              variant="danger"
              size="sm"
              loading={android.killing}
              onPress={android.kill}
              testID="host-android-kill"
            />
          ) : null}
        </DeviceCard>
      ) : null}
      {status ? (
        <DeviceCard
          icon={ANDROID_ICONS.device}
          title={android.device ? deviceLabel(android.device) : ANDROID_COPY.noDevice}
          subtitle={ANDROID_COPY.screenCardTitle}
          meta={android.device ? deviceMeta(android.device) : undefined}
          note={android.device ? null : ANDROID_COPY.noDevices}
        >
          {android.canOpen ? <Button label={ANDROID_COPY.openScreen} icon={ANDROID_ICONS.open} size="sm" onPress={android.openScreen} /> : null}
          <Chip
            label={android.device ? deviceLabel(android.device) : ANDROID_COPY.noDevice}
            icon={ANDROID_ICONS.device}
            disabled={android.devicePicker.options.length === 0}
            onPress={android.devicePicker.open}
          />
          <Button
            label={STREAM_COPY.open}
            icon={ANDROID_ICONS.settings}
            variant="secondary"
            size="sm"
            onPress={() => android.openStreamSettings()}
            testID="host-stream-settings"
          />
        </DeviceCard>
      ) : null}
      {status && link && android.localLink ? <LocalLinkCard kind="android" link={link}>{linkButton}</LocalLinkCard> : null}
      {status && link && !android.localLink && (android.linkable || link.configured) ? (
        <DeviceCard
          icon={ANDROID_ICONS.link}
          title={ANDROID_COPY.linkTitle}
          subtitle={link.sandboxUrl ?? ANDROID_COPY.notLinked}
          monoSubtitle={link.sandboxUrl !== null}
          badge={linkBadge(link)}
          error={link.lastError}
          note={link.lastError || android.direct ? null : (android.linkBlocked ?? (android.canLink ? ANDROID_COPY.linkMessage : ANDROID_COPY.noSandbox))}
        >
          {linkButton}
          {link.configured ? (
            <Button
              label={ANDROID_COPY.unlink}
              icon={ANDROID_ICONS.unlink}
              variant="secondary"
              size="sm"
              loading={android.unlinking}
              onPress={android.unlink}
            />
          ) : null}
        </DeviceCard>
      ) : null}
      <Menu
        visible={android.avdPicker.visible}
        title={ANDROID_COPY.avdSheetTitle}
        items={menuItems(android.avdPicker.options, android.avd)}
        onSelect={android.avdPicker.select}
        onClose={android.avdPicker.close}
        footnote={ANDROID_COPY.avdFootnote}
      />
      <Menu
        visible={android.devicePicker.visible}
        title={ANDROID_COPY.deviceSheetTitle}
        items={menuItems(android.devicePicker.options, android.device?.serial ?? null)}
        onSelect={android.devicePicker.select}
        onClose={android.devicePicker.close}
        footnote={ANDROID_COPY.deviceFootnote}
      />
    </ListSection>
  );
};

export default HostAndroid;
