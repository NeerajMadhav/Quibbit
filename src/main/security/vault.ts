/** Keeps the online service key encrypted with the system's own protection (DPAPI, Keychain or secret store). */
import { safeStorage } from 'electron';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export class Vault {
  private file: string; private memory: string | null = null;
  constructor(folder: string) { this.file = join(folder, 'online-key.bin'); }
  /** Linux without a secret store would only pretend to encrypt, so the key then lives in memory until quit. */
  private async safe(): Promise<boolean> { return (await safeStorage.isAsyncEncryptionAvailable()) && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'); }
  async get(): Promise<string | null> {
    if (this.memory) return this.memory; if (!existsSync(this.file) || !(await this.safe())) return null;
    try { const { result } = await safeStorage.decryptStringAsync(readFileSync(this.file)); return (this.memory = result); } catch { return null; }
  }
  async set(key: string): Promise<void> { this.memory = key; if (await this.safe()) writeFileSync(this.file, await safeStorage.encryptStringAsync(key), { mode: 0o600 }); }
  clear(): void { this.memory = null; rmSync(this.file, { force: true }); }
}
