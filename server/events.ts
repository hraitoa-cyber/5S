import type { Response } from 'express';

export type RealtimeEventType =
  | 'inspections_changed'
  | 'kaizen_changed'
  | 'departments_changed'
  | 'settings_changed'
  | 'users_changed'
  | 'logs_changed';

interface SseClient {
  id: string;
  res: Response;
}

const clients = new Map<string, SseClient>();

export function addSseClient(id: string, res: Response): void {
  clients.set(id, { id, res });
}

export function removeSseClient(id: string): void {
  clients.delete(id);
}

export function broadcastEvent(type: RealtimeEventType, payload: Record<string, unknown> = {}): void {
  const message = `event: ${type}\ndata: ${JSON.stringify({ ...payload, ts: Date.now() })}\n\n`;
  for (const [id, client] of clients.entries()) {
    try {
      client.res.write(message);
    } catch {
      clients.delete(id);
    }
  }
}
