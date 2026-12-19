// One authoritative Node process owns every city and mode. Multiple replicas
// would need coordinated admission before they could share this limit.
export function activePlayerLimit(value = process.env.AIRPORT_CHAOS_MAX_ACTIVE_PLAYERS): number {
  if (value === undefined) return 6;
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new Error('AIRPORT_CHAOS_MAX_ACTIVE_PLAYERS must be a positive integer.');
  return Number(value);
}

type Lease = { tab?: string; until: number };
type Reservation = Lease & { kind: 'reservation'; startedAt: number; mission?: { id: string; attemptId: string } };
type Seat<S> = {
  active?: { socket: S; tab?: string };
  reservation?: Reservation;
  hold?: Lease;
  timer?: NodeJS.Timeout;
};

// One seat per verified session token hash. A second tab can prepare a
// replacement while the original flight is still connected. Separate device
// logins have independent sessions, even if they share a pilot.
export class GameplayCapacity<S extends object> {
  private readonly seats = new Map<string, Seat<S>>();
  private rejected = 0;

  constructor(readonly limit = activePlayerLimit()) {}

  private update(key: string, seat: Seat<S>, now = Date.now()) {
    if (seat.timer) clearTimeout(seat.timer);
    if (seat.reservation && seat.reservation.until <= now) seat.reservation = undefined;
    if (seat.hold && seat.hold.until <= now) seat.hold = undefined;
    if (!seat.active && !seat.reservation && !seat.hold) {
      this.seats.delete(key);
      return;
    }
    this.seats.set(key, seat);
    const until = Math.min(seat.reservation?.until ?? Infinity, seat.hold?.until ?? Infinity);
    if (until !== Infinity) {
      seat.timer = setTimeout(() => {
        if (this.seats.get(key) === seat) this.update(key, seat);
      }, until - now).unref();
    }
  }

  // Timers can be delayed under load. Enforce absolute deadlines at admission too.
  private expire(now: number) {
    for (const [key, seat] of this.seats)
      if ((seat.reservation && seat.reservation.until <= now) || (seat.hold && seat.hold.until <= now))
        this.update(key, seat, now);
  }

  available(key: string): boolean {
    this.expire(Date.now());
    if (this.seats.has(key) || this.seats.size < this.limit) return true;
    this.rejected++;
    return false;
  }

  reserve(key: string, tab?: string, ticket = false) {
    if (!this.available(key)) return;
    const seat: Seat<S> = this.seats.get(key) ?? {};
    // Native ticket requests cannot extend a reconnect hold or a loading deadline.
    if (seat.reservation && seat.reservation.tab === tab) return seat.reservation;
    if (ticket && (seat.active || seat.hold || seat.reservation)) return { kind: 'existing' } as const;
    const startedAt = Date.now();
    seat.reservation = { kind: 'reservation', tab, startedAt, until: startedAt + 30_000 };
    this.update(key, seat);
    return seat.reservation;
  }

  reservationStart(key: string, tab?: string) {
    const slot = this.seats.get(key)?.reservation;
    return slot && tab && slot.tab === tab && slot.until > Date.now() ? slot.startedAt : undefined;
  }

  cancel(key: string, tab?: string, expected?: Reservation) {
    const seat = this.seats.get(key);
    if (!seat?.reservation || seat.reservation.tab !== tab || (expected && seat.reservation !== expected)) return;
    seat.reservation = undefined;
    this.update(key, seat);
  }

  exit(key: string, tab: string) {
    const seat = this.seats.get(key);
    if (!seat) return;
    if (seat.hold?.tab === tab) seat.hold = undefined;
    if (seat.reservation?.tab === tab) seat.reservation = undefined;
    this.update(key, seat);
  }

  cancelMission(key: string, attemptId: string) {
    const launch = this.seats.get(key)?.reservation;
    if (launch?.mission?.attemptId === attemptId) this.cancel(key, launch.tab);
  }

  revoke(key: string) {
    clearTimeout(this.seats.get(key)?.timer);
    this.seats.delete(key);
  }

  connect(key: string, socket: S, tab?: string): boolean {
    if (!this.available(key)) return false;
    this.revoke(key);
    this.seats.set(key, { active: { socket, tab } });
    return true;
  }

  owns(key: string | undefined, socket: S | undefined): boolean {
    return !!key && !!socket && this.seats.get(key)?.active?.socket === socket;
  }

  disconnect(key: string, socket: S, graceMs = 0) {
    const seat = this.seats.get(key);
    if (!seat?.active || seat.active.socket !== socket) return;
    const { tab } = seat.active;
    seat.active = undefined;
    if (graceMs > 0) seat.hold = { until: Date.now() + graceMs, tab };
    else if (seat.reservation?.tab === tab) seat.reservation = undefined;
    this.update(key, seat);
  }

  diagnostics() {
    this.expire(Date.now());
    const counts = { active: 0, reservations: 0, reconnectHolds: 0, rejectedLaunches: this.rejected };
    for (const seat of this.seats.values()) {
      if (seat.active) counts.active++;
      else if (seat.reservation) counts.reservations++;
      else counts.reconnectHolds++;
    }
    return counts;
  }
}
