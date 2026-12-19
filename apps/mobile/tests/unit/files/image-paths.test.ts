import { extractImagePaths } from "@/features/attachments/utils/image-paths";

describe("extractImagePaths", () => {
  it("finds absolute image paths in prose and code spans, once each", () => {
    const text = "**Before:** `/tmp/shots/before.png` shows it. Then /tmp/shots/off.PNG. Again `/tmp/shots/before.png`.";
    expect(extractImagePaths(text)).toEqual(["/tmp/shots/before.png", "/tmp/shots/off.PNG"]);
  });

  it("ignores relative paths, urls and non-images", () => {
    expect(extractImagePaths("see shots/a.png, https://x.dev/a.png and /tmp/a.txt")).toEqual([]);
  });
});
