import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedClientSignature = '';

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

export function getRuntimeSupabaseCredentials(): {
  url: string;
  serviceKey: string;
} {
  // Leitura dinâmica em runtime para evitar que o Next.js congele um valor antigo de build
  // dentro das Serverless Functions da Netlify/Vercel.
  const env = process.env;
  const rawUrl = cleanEnvValue(
    env['SUPABASE_URL'] || env['NEXT_PUBLIC_SUPABASE_URL']
  );
  const url = rawUrl.replace(/\/+$/, '');

  let serviceKey = cleanEnvValue(
    env['SUPABASE_SERVICE_ROLE_KEY'] || env['SUPABASE_SERVICE_KEY']
  );
  if (serviceKey.toLowerCase().startsWith('bearer ')) {
    serviceKey = serviceKey.slice(7).trim();
  }

  return { url, serviceKey };
}

export function isSupabaseAdminConfigured(): boolean {
  const { url, serviceKey } = getRuntimeSupabaseCredentials();
  if (!url || !serviceKey) return false;
  if (url.includes('YOUR-PROJECT') || serviceKey.includes('YOUR_SUPABASE')) {
    return false;
  }
  return true;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) return null;
  const { url, serviceKey } = getRuntimeSupabaseCredentials();

  const signature = `${url}|${serviceKey}`;
  if (!cachedAdminClient || cachedClientSignature !== signature) {
    cachedAdminClient = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedClientSignature = signature;
  }
  return cachedAdminClient;
}
