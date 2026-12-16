export function prepareNotifications(): void {}

export async function getExpoPushToken(): Promise<string | null> {
  return null;
}

export function subscribePushTokenChanges(_onChange: () => void): () => void {
  return () => {};
}

export function subscribeNotificationTaps(_onTap: (data: unknown) => void): () => void {
  return () => {};
}
