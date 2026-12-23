import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AccountSettingsPayload,
  sanitizeAccountSettings,
} from './whatsapp-account-utils';

export interface StoredWhatsappAccount {
  accountId: string;
  phoneNumber: string;
  displayName: string;
  deviceType: string;
  settings: AccountSettingsPayload;
  createdAt: string;
  updatedAt: string;
}

interface WhatsappAccountsFile {
  accounts: Record<string, StoredWhatsappAccount>;
}

const LOCAL_DATA_FILE = path.join(
  process.cwd(),
  'data',
  'whatsapp-accounts.json'
);
const TMP_DATA_FILE = path.join(os.tmpdir(), 'rec-music-whatsapp-accounts.json');

function readStoreFile(): WhatsappAccountsFile {
  for (const filePath of [LOCAL_DATA_FILE, TMP_DATA_FILE]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<WhatsappAccountsFile>;
        if (parsed && parsed.accounts && typeof parsed.accounts === 'object') {
          return { accounts: parsed.accounts };
        }
      }
    } catch {
      // Try fallback location
    }
  }
  return { accounts: {} };
}

function writeStoreFile(data: WhatsappAccountsFile): void {
  for (const filePath of [LOCAL_DATA_FILE, TMP_DATA_FILE]) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      return;
    } catch {
      // Fallback to /tmp if project directory is read-only
    }
  }
}

export function getStoredWhatsappAccount(
  accountId: string
): StoredWhatsappAccount | null {
  const store = readStoreFile();
  return store.accounts[accountId] || null;
}

export function upsertStoredWhatsappAccount(params: {
  accountId: string;
  phoneNumber: string;
  displayName?: string;
  deviceType?: string;
  settings?: AccountSettingsPayload;
}): StoredWhatsappAccount {
  const store = readStoreFile();
  const existing = store.accounts[params.accountId];
  const nowIso = new Date().toISOString();
  const safeIncomingSettings = sanitizeAccountSettings(params.settings);

  const next: StoredWhatsappAccount = {
    accountId: params.accountId,
    phoneNumber: params.phoneNumber || existing?.phoneNumber || '',
    displayName:
      params.displayName?.trim() || existing?.displayName || 'Ouvinte REC Music',
    deviceType: params.deviceType?.trim() || existing?.deviceType || 'Dispositivo',
    settings: {
      ...(existing?.settings || {}),
      ...safeIncomingSettings,
    },
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  store.accounts[params.accountId] = next;
  writeStoreFile(store);
  return next;
}

export function updateStoredAccountSettings(
  accountId: string,
  settings: AccountSettingsPayload
): StoredWhatsappAccount | null {
  const store = readStoreFile();
  const existing = store.accounts[accountId];
  const nowIso = new Date().toISOString();
  const safeIncoming = sanitizeAccountSettings(settings);
  const phoneNumber = existing?.phoneNumber || accountId.replace(/^wa-/, '');

  const next: StoredWhatsappAccount = {
    accountId,
    phoneNumber,
    displayName: existing?.displayName || 'Ouvinte REC Music',
    deviceType: existing?.deviceType || 'Dispositivo',
    settings: {
      ...(existing?.settings || {}),
      ...safeIncoming,
    },
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  store.accounts[accountId] = next;
  writeStoreFile(store);
  return next;
}

export function updateStoredAccountName(
  accountId: string,
  displayName: string
): void {
  const clean = displayName.trim();
  if (!clean) return;
  const store = readStoreFile();
  const existing = store.accounts[accountId];
  if (!existing) return;
  existing.displayName = clean;
  existing.updatedAt = new Date().toISOString();
  store.accounts[accountId] = existing;
  writeStoreFile(store);
}
