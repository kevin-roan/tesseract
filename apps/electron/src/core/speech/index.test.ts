import { describe, expect, it } from "vitest";
import { fixWavSizes, parseEspeakVoices, pickVoice } from ".";

const VOICES = `Pty Language       Age/Gender VoiceName          File                 Other Languages
 5  af              --/M      Afrikaans          gmw/af
 2  en-gb           --/M      English_(Great_Britain) gmw/en               (en 2)
 2  en-us           --/M      English_(America)  gmw/en-US            (en 3)
 5  variant         --/M      Storm              !v/Storm             (en-us 5)
 5  en-us           --/M      us-mbrola-1        mb/mb-us1
`;

describe("speech", () => {
  it("lists the installed eSpeak voices without variants and mbrola", () => {
    expect(parseEspeakVoices(VOICES)).toEqual([
      { id: "af", name: "Afrikaans", language: "af" },
      { id: "en-gb", name: "English (Great Britain)", language: "en-gb" },
      { id: "en-us", name: "English (America)", language: "en-us" },
    ]);
  });

  it("uses the chosen voice only when it is installed, then the system language", () => {
    const voices = parseEspeakVoices(VOICES);
    expect(pickVoice(voices, "af", "en-US")).toBe("af");
    expect(pickVoice(voices, "--version", "en-US")).toBe("en-us");
    expect(pickVoice(voices, "", "en-IN")).toBe("en-gb");
    expect(pickVoice(voices, "", "xx")).toBe("en");
  });

  it("writes the real sizes into a streamed WAV header", () => {
    const wav = fixWavSizes(Buffer.alloc(144));
    expect(wav.readUInt32LE(4)).toBe(136);
    expect(wav.readUInt32LE(40)).toBe(100);
  });
});
