import { describe, expect, it } from "vitest";
import { apnsEnv } from "./apns";

const settings = { apnsKeyFile: "/keys/AuthKey_ABC123DEF4.p8", apnsTeamId: "TEAM123456" };

describe("apnsEnv", () => {
  it("passes the key, its id and the team", () => {
    expect(apnsEnv(settings, {}, () => true)).toEqual({
      TESSERACT_APNS_KEY_FILE: "/keys/AuthKey_ABC123DEF4.p8",
      TESSERACT_APNS_KEY_ID: "ABC123DEF4",
      TESSERACT_APNS_TEAM_ID: "TEAM123456",
    });
  });

  it("passes nothing unless everything is usable", () => {
    expect(apnsEnv(settings, {}, () => false)).toEqual({});
    expect(apnsEnv({ ...settings, apnsTeamId: "" }, {}, () => true)).toEqual({});
    expect(apnsEnv({ ...settings, apnsKeyFile: "/keys/key.p8" }, {}, () => true)).toEqual({});
    expect(apnsEnv({ ...settings, apnsKeyFile: "AuthKey_ABC123DEF4.p8" }, {}, () => true)).toEqual({});
    expect(apnsEnv(settings, { TESSERACT_APNS_KEY_FILE: "/other.p8" }, () => true)).toEqual({});
  });
});
