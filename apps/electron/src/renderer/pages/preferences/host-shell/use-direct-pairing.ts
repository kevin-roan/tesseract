import { useQuery } from "@tanstack/react-query";
import type { DirectTarget } from "../../../components/PairDialog";
import { ipc } from "../../../lib/ipc";
import { DIRECT_PAIRING_KEY } from "./constants";

export function useDirectPairing(open: boolean): DirectTarget | null {
  const { data } = useQuery({
    queryKey: DIRECT_PAIRING_KEY,
    queryFn: () => ipc.connection.directPairing().catch(() => null),
    enabled: open,
    staleTime: 0,
    retry: false,
  });
  if (!data) return null;
  const { active, ...pairing } = data;
  return { active, pairing: { kind: "ready", ...pairing } };
}
