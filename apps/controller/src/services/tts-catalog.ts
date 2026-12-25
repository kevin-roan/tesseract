import type { TtsVoice } from "@tesseract/protocol";

export type TtsFile = { url: string; sha256: string; bytes: number };
export type TtsCatalogVoice = Pick<TtsVoice, "id" | "name" | "accent" | "quality"> & { model: TtsFile; config: TtsFile };
export type TtsCatalog = {
  /** By `process.arch`; Linux builds only. */
  engines: Partial<Record<string, TtsFile>>;
  voices: TtsCatalogVoice[];
};

const ENGINE_RELEASE = "https://github.com/rhasspy/piper/releases/download/2023.11.14-2";
const VOICES = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en";

function voice(
  id: string,
  name: string,
  modelSha256: string,
  modelBytes: number,
  configSha256: string,
  configBytes: number,
): TtsCatalogVoice {
  const [locale, speaker, quality] = id.split("-") as [string, string, TtsVoice["quality"]];
  const url = `${VOICES}/${locale}/${speaker}/${quality}/${id}.onnx`;
  return {
    id,
    name,
    quality,
    accent: locale === "en_GB" ? "British" : "US",
    model: { url, sha256: modelSha256, bytes: modelBytes },
    config: { url: `${url}.json`, sha256: configSha256, bytes: configBytes },
  };
}

/** Pinned by checksum. The first installed voice is what "automatic" reads with, so the quick ones lead: a high one takes about three times as long. */
export const TTS_CATALOG: TtsCatalog = {
  engines: {
    x64: { url: `${ENGINE_RELEASE}/piper_linux_x86_64.tar.gz`, sha256: "a50cb45f355b7af1f6d758c1b360717877ba0a398cc8cbe6d2a7a3a26e225992", bytes: 26460462 },
    arm64: { url: `${ENGINE_RELEASE}/piper_linux_aarch64.tar.gz`, sha256: "fea0fd2d87c54dbc7078d0f878289f404bd4d6eea6e7444a77835d1537ab88eb", bytes: 26004717 },
  },
  voices: [
    voice("en_US-lessac-medium", "Lessac", "5efe09e69902187827af646e1a6e9d269dee769f9877d17b16b1b46eeaaf019f", 63201294, "efe19c417bed055f2d69908248c6ba650fa135bc868b0e6abb3da181dab690a0", 4885),
    voice("en_US-hfc_female-medium", "HFC Female", "914c473788fc1fa8b63ace1cdcdb44588f4ae523d3ab37df1536616835a140b7", 63201294, "03f1fa0622b80463283592d97aca9f6e89aec345a5c56b7257723e0093c58b6c", 5033),
    voice("en_US-amy-medium", "Amy", "b3a6e47b57b8c7fbe6a0ce2518161a50f59a9cdd8a50835c02cb02bdd6206c18", 63201294, "95a23eb4d42909d38df73bb9ac7f45f597dbfcde2d1bf9526fdeaf5466977d77", 4882),
    voice("en_US-joe-medium", "Joe", "58afce0321b8d9c46d7cdf9c16500cc55a793b4220212dba6b70fb788b3baf06", 63201294, "3d6d5410b3795cb1950595247ef8f06190719e6fdbfa3a2356d8ec368e1aad33", 4794),
    voice("en_GB-alba-medium", "Alba", "401369c4a81d09fdd86c32c5c864440811dbdcc66466cde2d64f7133a66ad03b", 63201294, "aa965a2f02ecced632c2694e1fc72bbff6d65f265fab567ca945918c73dd89f4", 4888),
    voice("en_GB-northern_english_male-medium", "Northern English", "57a219ae8e638873db7d18893304be5069c42868f392bb95c3ff17f0690d0689", 63201294, "69557ed3d974463453e9b0c09dd99a7ed0e52b8b87b64b357dbeeb2540a97d47", 4847),
    voice("en_US-ryan-high", "Ryan", "b3990d7606e183ec8dbfba70a4607074f162de1a0c412e0180d1ff60bb154eca", 120786792, "c6d3b98f08315cb4bebf0d49d50fc4ff491b503c64b940cd3d5ca28543b48011", 4166),
  ],
};
