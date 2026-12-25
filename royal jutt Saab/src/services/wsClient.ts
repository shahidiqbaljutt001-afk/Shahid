export type WsEventHandler = (data: Record<string, unknown>) => void;

export class RoyalWsClient {
  private ws: WebSocket | null = null;
  private token: string | null = null;
  private handlers = new Set<WsEventHandler>();
  private queue: string[] = [];
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private intentionallyClosed = false;
  private currentRoomId: string | null = null;
  private wsOpenedOnce = false;
  private wsFailures = 0;
  private httpFallbackMode = false;

  public connect(token: string) {
    this.token = token;
    this.intentionallyClosed = false;
    this.wsFailures = 0;
    this.httpFallbackMode = false;
    this.openSocket();
  }

  private openSocket() {
    if (!this.token || this.httpFallbackMode) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(this.token)}`;
      const sock = new WebSocket(url);
      this.ws = sock;

      sock.onopen = () => {
        this.wsOpenedOnce = true;
        this.wsFailures = 0;
        this.stopHttpPolling();
        if (this.currentRoomId) {
          this.send({ type: 'room:join', roomId: this.currentRoomId });
        }
        while (this.queue.length > 0) {
          const msg = this.queue.shift();
          if (msg && sock.readyState === WebSocket.OPEN) {
            sock.send(msg);
          }
        }
      };

      sock.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data) as Record<string, unknown>;
          this.handlers.forEach((fn) => fn(data));
        } catch {
          // ignore invalid frames
        }
      };

      sock.onerror = () => {
        if (!this.wsOpenedOnce) {
          this.wsFailures += 1;
        }
      };

      sock.onclose = () => {
        if (this.intentionallyClosed || !this.token) return;
        if (!this.wsOpenedOnce && this.wsFailures >= 1) {
          // Running on Cloudflare Pages Functions (no /ws upgrade): use seamless D1 HTTP polling fallback
          this.httpFallbackMode = true;
          this.flushQueueToHttp();
          if (this.currentRoomId) {
            this.startHttpPolling();
          }
          return;
        }
        if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.openSocket(), 1800);
      };
    } catch {
      this.httpFallbackMode = true;
      if (this.currentRoomId) this.startHttpPolling();
    }
  }

  private async pollRoomStateOnce() {
    if (!this.currentRoomId || this.intentionallyClosed) return;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(this.currentRoomId)}/live`, {
        headers: this.token ? { Authorization: `Bearer ${this.token}`, 'X-Requested-With': 'RoyalJutt' } : { 'X-Requested-With': 'RoyalJutt' },
        credentials: 'same-origin',
      });
      if (!res.ok) return;
      const data = (await res.json()) as Record<string, unknown>;
      if (data && data.roomId) {
        this.handlers.forEach((fn) => fn(data));
      }
    } catch {
      // ignore transient poll failures
    }
  }

  private startHttpPolling() {
    this.stopHttpPolling();
    void this.pollRoomStateOnce();
    this.pollTimer = window.setInterval(() => {
      void this.pollRoomStateOnce();
    }, 2200);
  }

  private stopHttpPolling() {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async sendViaHttp(payload: Record<string, unknown>) {
    const roomId = typeof payload.roomId === 'string' ? payload.roomId : this.currentRoomId;
    if (!roomId || !this.token) return;
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.token}`,
          'X-Requested-With': 'RoyalJutt',
        },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { state?: Record<string, unknown> };
      if (data?.state) {
        this.handlers.forEach((fn) => fn(data.state!));
      }
    } catch {
      // ignore
    }
  }

  private flushQueueToHttp() {
    while (this.queue.length > 0) {
      const raw = this.queue.shift();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        void this.sendViaHttp(parsed);
      } catch {}
    }
  }

  public joinRoom(roomId: string) {
    this.currentRoomId = roomId;
    this.send({ type: 'room:join', roomId });
    if (this.httpFallbackMode) {
      this.startHttpPolling();
    }
  }

  public leaveRoom() {
    const prev = this.currentRoomId;
    this.send({ type: 'room:leave', roomId: prev || undefined });
    this.currentRoomId = null;
    this.stopHttpPolling();
  }

  public send(payload: Record<string, unknown>) {
    if (this.httpFallbackMode) {
      void this.sendViaHttp(payload);
      return;
    }
    const encoded = JSON.stringify(payload);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(encoded);
    } else {
      this.queue.push(encoded);
    }
  }

  public subscribe(fn: WsEventHandler): () => void {
    this.handlers.add(fn);
    return () => {
      this.handlers.delete(fn);
    };
  }

  public disconnect() {
    this.intentionallyClosed = true;
    this.token = null;
    this.currentRoomId = null;
    this.stopHttpPolling();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const wsClient = new RoyalWsClient();
