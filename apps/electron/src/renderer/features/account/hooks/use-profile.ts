import { useQuery } from "@tanstack/react-query";
import { ipc } from "../../../lib/ipc";
import { TAILNET_AVATAR_KEY } from "../constants";
import { signedInAs } from "../model";
import { useAccountState } from "./use-account-state";
import { useHostTailnetState } from "./use-host-tailnet";

export interface Profile {
  name: string;
  photo: string | null;
}

/** Who is signed in on this computer, with their photo; null when signed out. */
export function useProfile(): Profile | null {
  const account = useAccountState();
  const tailnet = useHostTailnetState();
  const name = signedInAs(account, tailnet);
  const photoUrl = name && !account?.account ? tailnet?.user?.profilePicUrl : undefined;
  const photo = useQuery({
    queryKey: [...TAILNET_AVATAR_KEY, photoUrl],
    queryFn: () => ipc.tailnet.avatar(),
    enabled: Boolean(photoUrl),
    staleTime: (query) => (query.state.data ? Infinity : 0),
    retry: false,
  });
  return name ? { name, photo: photo.data ?? null } : null;
}
