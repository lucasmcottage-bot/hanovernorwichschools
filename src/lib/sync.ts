import type { Conversation, Settings } from '../types';
import { authClient } from './auth';

type SyncedData = { settings: Settings; conversations: Conversation[] };

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastPushed = '';

function payload(settings: Settings, conversations: Conversation[]): string {
  return JSON.stringify({ settings, conversations });
}

export function isSignedInForSync(): boolean {
  return authClient !== null;
}

// Push local data to the cloud for the signed-in account (debounced)
export function pushSync(settings: Settings, conversations: Conversation[]): void {
  if (!authClient) return;
  const body = payload(settings, conversations);
  if (body === lastPushed) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const client = authClient;
    if (!client) return;
    const { data } = await client.auth.getSession();
    if (!data.session) return;
    lastPushed = body;
    await client
      .from('user_data')
      .upsert({
        user_id: data.session.user.id,
        settings,
        conversations,
        updated_at: new Date().toISOString(),
      });
  }, 1500);
}

// Pull cloud data for the signed-in account. Returns null if none exists.
export async function pullSync(): Promise<SyncedData | null> {
  if (!authClient) return null;
  const { data } = await authClient.auth.getSession();
  if (!data.session) return null;
  const { data: row, error } = await authClient
    .from('user_data')
    .select('settings, conversations')
    .eq('user_id', data.session.user.id)
    .maybeSingle();
  if (error || !row) return null;
  return {
    settings: row.settings as Settings,
    conversations: (row.conversations as Conversation[]) ?? [],
  };
}

export function markPushed(settings: Settings, conversations: Conversation[]): void {
  lastPushed = payload(settings, conversations);
}
