import type { Conversation, Settings } from '../types';
import { authClient } from './auth';

type SyncedData = { settings: Settings; conversations: Conversation[] };

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastPushed = '';
let syncGeneration = 0;
export function cancelSync(){syncGeneration++;if(syncTimer)clearTimeout(syncTimer);syncTimer=null;lastPushed='';}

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
  if (syncTimer) clearTimeout(syncTimer);
  const generation=++syncGeneration;
  if(body===lastPushed)return;
  const client=authClient;
  const sessionPromise=client.auth.getSession();
  const send=async(attempt=0)=>{
    try {
      const {data:original}=await sessionPromise;
      const {data:current}=await client.auth.getSession();
      if(generation!==syncGeneration||!original.session||original.session.user.id!==current.session?.user.id)return;
      const {error}=await client.from('user_data').upsert({user_id:original.session.user.id,settings,conversations,updated_at:new Date().toISOString()});
      if(error)throw error;
      if(generation===syncGeneration)lastPushed=body;
    }catch{
      if(generation===syncGeneration&&attempt<4)syncTimer=setTimeout(()=>void send(attempt+1),2000*2**attempt);
    }
  };
  syncTimer=setTimeout(()=>void send(),1500);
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
