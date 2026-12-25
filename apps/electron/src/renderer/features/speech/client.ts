import { connectionController } from "../../app/connection";
import { createApiClient } from "../../app/data/client";

export function connectedClient() {
  const { config } = connectionController().store.getState();
  return config ? createApiClient(config) : null;
}
