import { folderCrumbs, isProjectFolder } from "@/features/sandbox/utils/host-folders";

const home = "/home/me";

describe("folderCrumbs", () => {
  it("falls back to the home for controllers that send no root", () => {
    expect(folderCrumbs({ path: home, home })).toEqual([{ id: home, label: "Home" }]);
    expect(folderCrumbs({ path: "/home/me/Projects/app", home })).toEqual([
      { id: home, label: "Home" },
      { id: "/home/me/Projects", label: "Projects" },
      { id: "/home/me/Projects/app", label: "app" },
    ]);
  });

  it("goes from a projects root outside the home back up to the home", () => {
    const root = "/mnt/data/Projects";
    expect(folderCrumbs({ path: root, home, root }).map(({ id }) => id)).toEqual([home, root]);
    expect(folderCrumbs({ path: `${root}/work/app`, home, root })).toEqual([
      { id: home, label: "Home" },
      { id: root, label: "Projects" },
      { id: `${root}/work`, label: "work" },
      { id: `${root}/work/app`, label: "app" },
    ]);
  });

  it("keeps every step when the root is inside the home", () => {
    const root = `${home}/Projects`;
    expect(folderCrumbs({ path: `${root}/app`, home, root }).map(({ label }) => label)).toEqual(["Home", "Projects", "app"]);
  });

  it("does not mistake a sibling with the same prefix for a child", () => {
    expect(folderCrumbs({ path: "/mnt/data2/app", home, root: "/mnt/data" }).map(({ label }) => label)).toEqual(["Home", "data"]);
  });
});

describe("isProjectFolder", () => {
  it("refuses the home and the projects root", () => {
    const root = "/mnt/data/Projects";
    expect(isProjectFolder({ path: home, home })).toBe(false);
    expect(isProjectFolder({ path: root, home, root })).toBe(false);
    expect(isProjectFolder({ path: `${root}/app`, home, root })).toBe(true);
    expect(isProjectFolder({ path: `${home}/app`, home })).toBe(true);
  });
});
