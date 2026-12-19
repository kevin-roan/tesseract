import type { DartDefines, RunTarget } from "@tesseract/protocol";

const SECRET_KEY = /KEY|TOKEN|SECRET|PASSWORD/i;

export const FLUTTER_RUN_TARGETS: ReadonlySet<RunTarget> = new Set<RunTarget>(["flutter-web", "flutter-linux", "flutter-android"]);

export interface FlutterRunArgvInput {
  flutter: string;
  target: RunTarget;
  /** Port for `flutter-web`. */
  port?: number | string | null;
  /** Device serial for `flutter-android`. */
  serial?: string;
  dartDefines?: DartDefines;
  args?: string[];
}

/** `flutter run --machine -d <device> [--dart-define=K=V ...] [args ...]` as an argv array (never run through a shell). */
export function flutterRunArgv(input: FlutterRunArgvInput): string[] {
  const { flutter, target } = input;
  let base: string[];
  switch (target) {
    case "flutter-web":
      base = ["-d", "web-server", "--web-hostname", "0.0.0.0", "--web-port", String(input.port ?? "")];
      break;
    case "flutter-linux":
      base = ["-d", "linux"];
      break;
    case "flutter-android":
      base = ["-d", input.serial ?? ""];
      break;
    default:
      throw new Error(`Not a Flutter run target: ${target}`);
  }
  const defines = Object.entries(input.dartDefines ?? {}).map(([key, value]) => `--dart-define=${key}=${value}`);
  return [flutter, "run", "--machine", ...base, ...defines, ...(input.args ?? [])];
}

/** The same argv for logs and responses, with the values of secret-looking dart defines replaced by `***`. */
export function maskFlutterArgv(argv: string[]): string[] {
  return argv.map((arg) => {
    const match = /^--dart-define=([^=]*)=/.exec(arg);
    return match && SECRET_KEY.test(match[1]!) ? `--dart-define=${match[1]}=***` : arg;
  });
}

/** The values of secret-looking dart defines (at least 4 characters), to scrub from output that may echo them. */
export function secretDefineValues(dartDefines: DartDefines | undefined): string[] {
  return Object.entries(dartDefines ?? {})
    .filter(([key, value]) => SECRET_KEY.test(key) && value.length >= 4)
    .map(([, value]) => value);
}
