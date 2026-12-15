// Local-only encrypted storage: AES-GCM with a PBKDF2-derived key, persisted in IndexedDB.
const DB = location.protocol==='file:'?'found-it-v2-review':'found-it', STORE = 'vault', KEY = 'data';
const enc = new TextEncoder(), dec = new TextDecoder();

type Record_ = { salt: Uint8Array; iv: Uint8Array; data: ArrayBuffer };

function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function get(): Promise<Record_ | undefined> {
  const d = await db();
  return new Promise((res, rej) => {
    const r = d.transaction(STORE).objectStore(STORE).get(KEY);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const revision=(v?:Record_)=>v?Array.from(v.iv).join('.'):''
export class Conflict extends Error {}
async function put(v: Record_ | null, expected?:string) {
  const d = await db();
  return new Promise<void>((res, rej) => {
    const t = d.transaction(STORE, 'readwrite');
    const store=t.objectStore(STORE), current=store.get(KEY)
    current.onsuccess=()=>{
      if(expected!==undefined&&revision(current.result)!==expected){rej(new Conflict());t.abort();return}
      if(v)store.put(v,KEY)
      else store.delete(KEY)
    }
    t.onabort=()=>rej(t.error)
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}
async function derive(pass: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 250000, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export const hasVault = async () => !!(await get());
export const wipeVault = () => put(null);

export class Session {
  private constructor(private key: CryptoKey, private salt: Uint8Array, private version='') {}
  static async create(pass: string) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const s = new Session(await derive(pass, salt), salt);
    return s;
  }
  static async unlock<T>(pass: string): Promise<{ session: Session; data: T }> {
    return Session.decode<T>(pass,await get())
  }
  static async decode<T>(pass:string,rec?:Record_) {
    if (!rec) throw new Error('No vault');
    const key = await derive(pass, rec.salt);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv as BufferSource }, key, rec.data);
    return { session: new Session(key, rec.salt, revision(rec)), data: JSON.parse(dec.decode(plain)) };
  }
  async pack(data:unknown) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const buf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, enc.encode(JSON.stringify(data)));
    return { salt:this.salt,iv,data:buf }
  }
  async erase(){await put(null,this.version)}
  async save(data:unknown,previous:Session=this){
    const expected=previous.version,record=await this.pack(data)
    await put(record,expected)
    this.version=revision(record)
  }
}
