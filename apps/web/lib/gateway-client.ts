import { generateUUID } from "./uuid";

export type GatewayEventFrame = {
  type: "event";
  event: string;
  payload?: unknown;
  seq?: number;
};

export type GatewayResponseFrame = {
  type: "res";
  id: string;
  ok: boolean;
  payload?: unknown;
  error?: { code: string; message: string; details?: unknown };
};

export type GatewayHelloOk = {
  type: "hello-ok";
  protocol: number;
  auth?: {
    deviceToken?: string;
    role?: string;
    scopes?: string[];
  };
};

type Pending = {
  resolve: (value: unknown) => void;
  reject: (err: unknown) => void;
};

export class GatewayClient {
  private ws: WebSocket | null = null;
  private pending = new Map<string, Pending>();
  private closed = false;
  private lastSeq: number | null = null;
  private connectNonce: string | null = null;
  private connected = false;
  private onEvent?: (event: string, payload?: unknown) => void;
  private onClose?: (code: number, reason: string) => void;
  private onHello?: (hello: GatewayHelloOk) => void;

  constructor(
    private url: string,
    private token?: string,
    private password?: string,
    private instanceId?: string,
  ) {}

  connect(
    onEvent?: (event: string, payload?: unknown) => void,
    onClose?: (code: number, reason: string) => void,
    onHello?: (hello: GatewayHelloOk) => void,
  ) {
    this.onEvent = onEvent;
    this.onClose = onClose;
    this.onHello = onHello;
    this.closed = false;
    this.establishConnection();
  }

  stop() {
    this.closed = true;
    this.ws?.close();
    this.ws = null;
  }

  isConnected() {
    return this.connected;
  }

  private establishConnection() {
    if (this.closed) return;
    this.ws = new WebSocket(this.url);
    this.ws.withCredentials = true;

    // Set origin to match gateway's expected origin
    try {
      const url = new URL(this.url);
      this.ws.onopen = () => {
        // WebSocket doesn't allow setting Origin directly, but we can log it
        console.log("[Gateway] Connected from origin:", window.location.origin);
      };
    } catch {}

    this.ws.onopen = () => {
      console.log("[Gateway] Connected, sending connect request...");
      setTimeout(() => this.sendConnect(), 500);
    };

    this.ws.onmessage = (ev) => this.handleMessage(ev.data);

    this.ws.onclose = (ev) => {
      console.log("[Gateway] Closed:", ev.code, ev.reason);
      this.connected = false;
      this.onClose?.(ev.code, ev.reason);
    };

    this.ws.onerror = (err) => {
      console.error("[Gateway] Error:", err);
    };
  }

  private sendConnect() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const auth =
      this.token || this.password
        ? { token: this.token, password: this.password }
        : undefined;

    const params = {
      minProtocol: 3,
      maxProtocol: 3,
      client: {
        id: "webchat-ui",
        version: "1.0",
        platform: "web",
        mode: "webchat",
        instanceId: this.instanceId,
      },
      role: "operator",
      scopes: ["operator.admin", "operator.approvals", "operator.pairing"],
      auth,
    };

    this.request("connect", params)
      .then((hello) => {
        console.log("[Gateway] Connected successfully:", hello);
        this.connected = true;
        this.onHello?.(hello as GatewayHelloOk);
      })
      .catch((err) => {
        console.error("[Gateway] Connect failed:", err);
      });
  }

  private handleMessage(raw: string) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }

    const frame = parsed as { type?: unknown };

    if (frame.type === "event") {
      const evt = parsed as GatewayEventFrame;
      if (evt.event === "connect.challenge") {
        const payload = evt.payload as { nonce?: string } | undefined;
        if (payload?.nonce) {
          this.connectNonce = payload.nonce;
          this.sendConnect();
        }
        return;
      }
      const seq = typeof evt.seq === "number" ? evt.seq : null;
      if (seq !== null && this.lastSeq !== null && seq > this.lastSeq + 1) {
        console.warn("[Gateway] Gap detected:", this.lastSeq + 1, "->", seq);
      }
      this.lastSeq = seq;
      this.onEvent?.(evt.event, evt.payload);
      return;
    }

    if (frame.type === "res") {
      const res = parsed as GatewayResponseFrame;
      const p = this.pending.get(res.id);
      if (!p) return;
      this.pending.delete(res.id);
      if (res.ok) {
        p.resolve(res.payload);
      } else {
        p.reject(new Error(res.error?.message ?? "request failed"));
      }
    }
  }

  request<T = unknown>(method: string, params?: unknown): Promise<T> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error("gateway not connected"));
        return;
      }

      const id = generateUUID();
      const frame = { type: "req", id, method, params };
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      this.ws.send(JSON.stringify(frame));
    });
  }
}
