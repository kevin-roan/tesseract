import { randomBytes } from "node:crypto";
import { LIMITS, type Ticket } from "@tesseract/protocol";

const TICKET_BYTES = 32;
const MAX_OUTSTANDING = 10_000;

export class TicketStore {
  private readonly tickets = new Map<string, { expiresAt: number; subject: string | null }>();

  constructor(
    private readonly ttlMs: number = LIMITS.ticketTtlMs,
    private readonly now: () => number = Date.now,
  ) {}

  /** `subject`: who the ticket was issued to, read back by `redeem`. */
  issue(subject: string | null = null): Ticket {
    this.prune();
    if (this.tickets.size >= MAX_OUTSTANDING) {
      const oldest = this.tickets.keys().next().value;
      if (oldest !== undefined) this.tickets.delete(oldest);
    }
    const ticket = randomBytes(TICKET_BYTES).toString("base64url");
    const expiresAt = this.now() + this.ttlMs;
    this.tickets.set(ticket, { expiresAt, subject });
    return { ticket, expiresAt: new Date(expiresAt).toISOString() };
  }

  /** One-time use: a ticket is removed on the first attempt, valid or expired. */
  consume(ticket: string | null | undefined): boolean {
    return this.redeem(ticket) !== null;
  }

  /** `consume` that also tells who the ticket was issued to; null when it is not valid. */
  redeem(ticket: string | null | undefined): { subject: string | null } | null {
    const stored = ticket ? this.tickets.get(ticket) : undefined;
    if (!ticket || !stored) return null;
    this.tickets.delete(ticket);
    return stored.expiresAt > this.now() ? { subject: stored.subject } : null;
  }

  /** Checks a ticket without using it up (the host terminal page reads its terminal's info before streaming with the same ticket). */
  peek(ticket: string | null | undefined): boolean {
    if (!ticket) return false;
    const stored = this.tickets.get(ticket);
    return stored !== undefined && stored.expiresAt > this.now();
  }

  get size(): number {
    return this.tickets.size;
  }

  private prune(): void {
    const now = this.now();
    for (const [ticket, { expiresAt }] of this.tickets) {
      if (expiresAt <= now) this.tickets.delete(ticket);
    }
  }
}
