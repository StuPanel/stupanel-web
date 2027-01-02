/** A made-up live connection for the chat tests: nothing leaves the page, and each question is answered by the test. */
type Body = Record<string, unknown>;
type Said = { event: string; body: Body; done: boolean; /** The server answers. */ answer: (d: unknown) => void; /** No answer came in time. */ late: () => void };
export class Socket {
  connected = false; said: Said[] = [];
  private on_ = new Map<string, ((x: unknown) => void)[]>();
  on(e: string, f: (x: never) => void) { this.on_.set(e, [...(this.on_.get(e) ?? []), f as (x: unknown) => void]); return this; }
  timeout() { return this; }
  emit(event: string, body: Body, ack?: (err: unknown, d?: unknown) => void) {
    const s: Said = { event, body, done: !ack, answer: d => { s.done = true; ack?.(null, d); }, late: () => { s.done = true; ack?.(new Error("late")); } };
    this.said.push(s);
    return this;
  }
  /** Something the server sends by itself. */
  hear(event: string, x?: unknown) { if (event === "connect") this.connected = true; if (event === "disconnect") this.connected = false; (this.on_.get(event) ?? []).forEach(f => f(x)); }
  connect() { return this; }
  disconnect() { this.connected = false; return this; }
}
export const live: { now: Socket | null } = { now: null };
export const io = () => (live.now = new Socket());
