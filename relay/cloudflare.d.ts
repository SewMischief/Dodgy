// The few parts of Cloudflare the relay uses.
declare module 'cloudflare:workers' {
  export class DurableObject<E = unknown> {
    protected ctx: State;
    protected env: E;
    constructor(ctx: State, env: E);
  }
  export interface State {
    storage: { sql: { exec<T = Record<string, string | number | ArrayBuffer | null>>(q: string, ...v: unknown[]): Iterable<T> & { toArray(): T[] } } };
    acceptWebSocket(ws: Socket): void;
    setWebSocketAutoResponse(p: object): void;
    getWebSocketAutoResponseTimestamp(ws: Socket): Date | null;
    getWebSockets(): Socket[];
    waitUntil(p: Promise<unknown>): void;
  }
  export interface Socket extends WebSocket {
    accept(): void;
    serializeAttachment(v: unknown): void;
    deserializeAttachment(): unknown;
  }
  export interface Space { idFromName(name: string): object; get(id: object, o?: { locationHint?: string }): { fetch(r: Request): Promise<Response> } }
}
declare const WebSocketPair: new () => { 0: import('cloudflare:workers').Socket; 1: import('cloudflare:workers').Socket };
declare const WebSocketRequestResponsePair: new (ask: string, answer: string) => object;
interface ResponseInit { webSocket?: WebSocket; encodeBody?: 'automatic' | 'manual' }
