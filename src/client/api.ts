import type { RecordResponse, Role } from '../shared/types.ts';
import type { EventBody } from '../shared/schemas.ts';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let visitor: string | null = null;

/** This browser's random id, so it can see the photos and notes it adds and undo its own changes. See VISITOR_HEADER in the Worker. */
function visitorId(): string {
  if (visitor) return visitor;
  try {
    visitor = localStorage.getItem('rtp-visitor');
    if (!visitor) {
      visitor = crypto.randomUUID();
      localStorage.setItem('rtp-visitor', visitor);
    }
  } catch {
    // Storage blocked: photos and notes stay visible until the page is reloaded.
    visitor ??= crypto.randomUUID();
  }
  return visitor;
}

/** Every call carries the demo role. The Worker checks it again on every write. */
async function request(path: string, role: Role, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Demo-Role', role);
  headers.set('X-Demo-Visitor', visitorId());
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }
  if (!res.ok) {
    let message = 'Something went wrong. Try again.';
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Not JSON; keep the general message.
    }
    throw new ApiError(message, res.status);
  }
  return res;
}

export async function getJson<T>(path: string, role: Role): Promise<T> {
  return (await request(path, role)).json() as Promise<T>;
}

export async function recordEvent(id: string, role: Role, body: EventBody): Promise<RecordResponse> {
  const res = await request(`/deliveries/${encodeURIComponent(id)}/events`, role, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json() as Promise<RecordResponse>;
}

/** Takes back the last change on a delivery. `eventId` is the `undo` id the API gave for it. */
export async function undoEvent(id: string, role: Role, eventId: number): Promise<void> {
  await request(`/deliveries/${encodeURIComponent(id)}/undo`, role, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId }),
  });
}

export async function downloadCsv(path: string, role: Role, filename: string): Promise<void> {
  const blob = await (await request(path, role)).blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
