import { describe, expect, test } from "bun:test";
import { StartAppRunSchema } from "@tesseract/protocol";
import { flutterRunArgv, maskFlutterArgv } from "../../src/services/flutter-argv";

describe("flutterRunArgv", () => {
  test("linux with defines then args", () => {
    expect(
      flutterRunArgv({ flutter: "flutter", target: "flutter-linux", dartDefines: { API_BASE_URL: "http://localhost:8000/api/v1" }, args: ["--debug"] }),
    ).toEqual(["flutter", "run", "--machine", "-d", "linux", "--dart-define=API_BASE_URL=http://localhost:8000/api/v1", "--debug"]);
  });
  test("web and android devices", () => {
    expect(flutterRunArgv({ flutter: "f", target: "flutter-web", port: 8090 }).slice(3)).toEqual(["-d", "web-server", "--web-hostname", "0.0.0.0", "--web-port", "8090"]);
    expect(flutterRunArgv({ flutter: "f", target: "flutter-android", serial: "s1" }).slice(3)).toEqual(["-d", "s1"]);
  });
  test("rejects non-flutter targets", () => {
    expect(() => flutterRunArgv({ flutter: "f", target: "web-dev" })).toThrow();
  });
  test("masks secret defines", () => {
    expect(maskFlutterArgv(["--dart-define=API_TOKEN=abc", "--dart-define=URL=x=y"])).toEqual(["--dart-define=API_TOKEN=***", "--dart-define=URL=x=y"]);
  });
});

describe("StartAppRunSchema", () => {
  test("validates defines and args", () => {
    expect(StartAppRunSchema.safeParse({ target: "flutter-linux", dartDefines: { A_1: "x" }, args: ["--debug"] }).success).toBe(true);
    expect(StartAppRunSchema.safeParse({ target: "flutter-linux", dartDefines: { "1A": "x" } }).success).toBe(false);
    expect(StartAppRunSchema.safeParse({ target: "flutter-linux", dartDefines: { A: "x\ny" } }).success).toBe(false);
    expect(StartAppRunSchema.safeParse({ target: "flutter-linux", args: ["a\0b"] }).success).toBe(false);
  });
});
