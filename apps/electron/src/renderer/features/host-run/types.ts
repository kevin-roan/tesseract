export interface DefineRow {
  id: number;
  name: string;
  value: string;
}

export interface HostRunForm {
  folder: string;
  defines: readonly DefineRow[];
  args: string;
}

export type HostRunRequest = {
  folder: string;
  dartDefines: Record<string, string>;
  args: string[];
};
