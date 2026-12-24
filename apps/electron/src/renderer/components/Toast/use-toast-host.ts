import { useEffect } from "react";
import { useToastStore } from "./store";

export function useToastHost(scope: string) {
  const dropScope = useToastStore((state) => state.dropScope);
  useEffect(() => () => dropScope(scope), [scope, dropScope]);
}
