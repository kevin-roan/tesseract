import type {
  AndroidDevice,
  AndroidLinkInfo,
  AndroidStreamSettings,
  EmulatorInfo,
  HostAndroidStatus,
  LinkSandbox,
  StartEmulator,
  StopSignal,
  UpdateAndroidStream,
} from "@tesseract/protocol";
import { watch, type FSWatcher } from "node:fs";
import { errorMessage } from "../../core/errors";
import type { Logger } from "../../core/logger";
import type { AndroidLinkConfig, HostStateStore } from "../state";
import type { AndroidConfig } from "./config";
import { listAdbDevices } from "./devices";
import { EmulatorManager, type EmulatorOptions } from "./emulator";
import { AndroidLink, type LinkOptions, type LocalLinkDiscovery } from "./link";
import { AndroidScreens, type ScreenOptions } from "./screen";
import { SharedEmulators, type SharedEmulatorsOptions } from "./shared";

export type HostAndroidOptions = {
  emulator?: EmulatorOptions;
  link?: LinkOptions;
  screen?: ScreenOptions;
  shared?: SharedEmulatorsOptions;
  settingsDebounceMs?: number;
  /** The direct-access controller on this computer, linked automatically while no sandbox link is set. */
  localLink?: LocalLinkDiscovery | null;
};

const SETTINGS_DEBOUNCE_MS = 150;

/** The host's Android emulator, the screen stream of any adb device and the sandbox link, behind `/v1/android`. */
export class HostAndroid {
  readonly emulator: EmulatorManager;
  readonly link: AndroidLink;
  readonly screens: AndroidScreens;
  readonly shared: SharedEmulators;
  private readonly unsubscribe: () => void;
  private readonly unsubscribeShared: () => void;
  private readonly settingsDebounceMs: number;
  private streamKey: string;
  /** The stored sandbox link last applied; `host android link` changes it in `state.json` while the daemon runs. */
  private linkKey: string | null = null;
  private watcher: FSWatcher | null = null;
  private watchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly localLink: LocalLinkDiscovery | null;

  constructor(
    private readonly config: AndroidConfig,
    private readonly store: HostStateStore,
    identity: { hostId: string; version: string },
    private readonly logger: Logger,
    options: HostAndroidOptions = {},
  ) {
    this.settingsDebounceMs = options.settingsDebounceMs ?? SETTINGS_DEBOUNCE_MS;
    this.localLink = options.localLink ?? null;
    this.streamKey = JSON.stringify(store.androidStreamSettings());
    this.emulator = new EmulatorManager(config, logger, options.emulator);
    this.screens = new AndroidScreens(config, this.emulator, logger, { settings: () => store.androidStreamSettings(), ...options.screen });
    // The emulator the link already tunnels as the host emulator is not shared a second time.
    this.shared = new SharedEmulators(config, () => (this.emulator.current().serial && this.emulator.linkRefusal() === null ? this.emulator.serial : null), logger, options.shared);
    this.link = new AndroidLink(
      {
        ...identity,
        emulator: () => this.emulator.current(),
        adbd: () => this.emulator.adbdEndpoint(),
        refusal: () => this.emulator.linkRefusal(),
        shared: () => this.shared.list(),
        sharedAdbd: (serial) => this.shared.endpoint(serial),
        start: () => this.startDefault(),
      },
      logger,
      options.link,
    );
    this.unsubscribe = this.emulator.onChange((info) => {
      this.link.emulatorChanged(info);
      void this.shared.refresh();
    });
    this.unsubscribeShared = this.shared.onChange((devices) => this.link.sharedChanged(devices));
  }

  /**
   * Adopts a running emulator, then dials the stored link (else the direct-access controller on this computer) and
   * follows stream settings saved by `host stream`.
   */
  async init(): Promise<void> {
    this.watchSettings();
    await this.emulator.init();
    await this.shared.start();
    this.applyLink(this.store.read().androidLink);
  }

  private applyLink(stored: AndroidLinkConfig | null): void {
    this.linkKey = JSON.stringify(stored);
    if (!stored && this.localLink) this.link.configureLocal(this.localLink);
    else this.link.configure(stored);
  }

  /** A link saved by the CLI (`host android link` / `unlink`) is dialled without restarting the daemon. */
  private linkChanged(): void {
    let stored: AndroidLinkConfig | null;
    try {
      stored = this.store.read().androidLink;
    } catch {
      return;
    }
    if (JSON.stringify(stored) === this.linkKey) return;
    this.logger.info(stored ? "android link changed in the host state" : "android link removed in the host state");
    this.applyLink(stored);
  }

  async status(): Promise<HostAndroidStatus> {
    const reason = this.emulator.unavailableReason();
    const [avds, devices] = await Promise.all([this.emulator.listAvds(), this.devices()]);
    return {
      available: reason === null,
      reason,
      sdkRoot: this.config.sdkRoot,
      isolation: this.config.isolation,
      avds,
      scrcpy: this.config.scrcpyServer !== null && this.config.scrcpyVersion !== null,
      ffmpeg: this.config.ffmpeg !== null,
      emulator: this.emulator.current(),
      link: this.link.info(),
      stream: this.store.androidStreamSettings(),
      devices,
    };
  }

  devices(): Promise<AndroidDevice[]> {
    return listAdbDevices(this.config, this.emulator.serial);
  }

  streamSettings(): AndroidStreamSettings {
    return this.store.androidStreamSettings();
  }

  /** Open screens move to a session with the new settings. */
  updateStream(change: UpdateAndroidStream): AndroidStreamSettings {
    const settings = this.store.updateAndroidStream(change);
    this.streamChanged();
    return settings;
  }

  /** `state.json` is replaced by a rename, so the directory is watched. */
  private watchSettings(): void {
    try {
      this.watcher = watch(this.store.dir, () => {
        if (this.watchTimer) clearTimeout(this.watchTimer);
        this.watchTimer = setTimeout(() => {
          this.streamChanged();
          this.linkChanged();
        }, this.settingsDebounceMs);
      });
    } catch (error) {
      this.logger.warn("cannot watch the host state; stream settings and links saved by the CLI apply after a restart", { error: errorMessage(error) });
    }
  }

  private streamChanged(): void {
    let key: string;
    try {
      key = JSON.stringify(this.store.androidStreamSettings());
    } catch {
      return;
    }
    if (key === this.streamKey) return;
    this.streamKey = key;
    this.screens.restart();
  }

  start(input: StartEmulator): Promise<EmulatorInfo> {
    return this.emulator.start(input);
  }

  /** A sandbox asked over the link: start the last used AVD (else the first) unless an emulator already runs. */
  private async startDefault(): Promise<void> {
    const current = this.emulator.current();
    if (current.state === "running" || current.state === "starting") return;
    const avds = await this.emulator.listAvds();
    const avd = current.avd && avds.includes(current.avd) ? current.avd : avds[0];
    if (!avd) throw new Error("The host has no Android Virtual Device; create one in Android Studio's Device Manager");
    await this.emulator.start({ avd });
  }

  stop(signal?: StopSignal): EmulatorInfo {
    return this.emulator.stop(signal);
  }

  linkSandbox(input: LinkSandbox): AndroidLinkInfo {
    const link = { sandboxUrl: input.sandboxUrl.replace(/\/+$/, ""), token: input.token };
    this.store.setAndroidLink(link);
    this.applyLink(link);
    return this.link.info();
  }

  /** Back to the automatic local link when there is one. */
  unlinkSandbox(): AndroidLinkInfo {
    this.store.setAndroidLink(null);
    this.applyLink(null);
    return this.link.info();
  }

  async shutdown(): Promise<void> {
    this.unsubscribe();
    this.unsubscribeShared();
    this.shared.stop();
    this.watcher?.close();
    if (this.watchTimer) clearTimeout(this.watchTimer);
    this.link.shutdown();
    await this.screens.shutdown();
    await this.emulator.shutdown();
  }
}
