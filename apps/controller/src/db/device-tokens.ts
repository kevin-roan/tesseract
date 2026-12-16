import type { Database } from "bun:sqlite";
import type { ClaimService } from "@tesseract/protocol";
import type { DeviceTokenStore, StoredDeviceToken } from "../auth/device-claims";

type Row = Record<string, unknown>;

const fromRow = (row: Row): StoredDeviceToken => ({
  id: String(row.id),
  hash: String(row.hash),
  accountId: String(row.account_id),
  name: String(row.name),
  service: String(row.service) as ClaimService,
  createdAt: String(row.created_at),
  lastUsedAt: row.last_used_at == null ? null : String(row.last_used_at),
});

/** `device_tokens` and `used_claim_jtis` in state.db. */
export class SqliteDeviceTokenStore implements DeviceTokenStore {
  constructor(private readonly db: Database) {}

  devices(): StoredDeviceToken[] {
    return this.db.query<Row, []>("SELECT * FROM device_tokens ORDER BY created_at DESC, rowid DESC").all().map(fromRow);
  }

  saveDevice(device: StoredDeviceToken): void {
    this.db.transaction(() => {
      this.db.query("DELETE FROM device_tokens WHERE account_id = ? AND name = ? AND service = ?").run(device.accountId, device.name, device.service);
      this.db
        .query("INSERT INTO device_tokens (id, hash, account_id, name, service, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(device.id, device.hash, device.accountId, device.name, device.service, device.createdAt, device.lastUsedAt);
    })();
  }

  deleteDevice(id: string): boolean {
    return this.db.query("DELETE FROM device_tokens WHERE id = ?").run(id).changes > 0;
  }

  touchDevice(id: string, at: string): void {
    this.db.query("UPDATE device_tokens SET last_used_at = ? WHERE id = ?").run(at, id);
  }

  useJti(jti: string, expiresAt: number, now: number): boolean {
    return this.db.transaction(() => {
      this.db.query("DELETE FROM used_claim_jtis WHERE expires_at <= ?").run(now);
      return this.db.query("INSERT OR IGNORE INTO used_claim_jtis (jti, expires_at) VALUES (?, ?)").run(jti, expiresAt).changes === 1;
    })();
  }
}
