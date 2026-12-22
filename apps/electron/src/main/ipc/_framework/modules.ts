import type { ServiceModule } from "./define";

export const MODULES = import.meta.glob<{ default: ServiceModule }>("../*.ts", { eager: true });
