// Encryption. One password makes three separate keys: one to sign in, one to encrypt, one to
// hide entry names. Only the sign-in one ever leaves the device, and the others can't be worked out from it.
const Vault = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function open(email, password, rounds = 600000) {
    const raw = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const main = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('day-score/v1/' + email.trim().toLowerCase()), iterations: rounds }, raw, 256);
    const hk = await crypto.subtle.importKey('raw', main, 'HKDF', false, ['deriveBits', 'deriveKey']);
    const p = i => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(i) });
    return {
      login: b64(new Uint8Array(await crypto.subtle.deriveBits(p('sign-in'), hk, 256))) + 'aA1!',
      // not extractable: the page can use these keys but never read them out
      data: await crypto.subtle.deriveKey(p('entries'), hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
      names: await crypto.subtle.deriveKey(p('names'), hk, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])
    };
  }
  const name = async (v, key) => [...new Uint8Array(await crypto.subtle.sign('HMAC', v.names, enc.encode(key)))].map(x => x.toString(16).padStart(2, '0')).join('');
  async function lock(v, key, json) { // json is a string, or null for "removed"
    const id = await name(v, key), iv = crypto.getRandomValues(new Uint8Array(12));
    let text = `[${JSON.stringify(key)},${json === null ? 'null' : json}]`, t = enc.encode(text);
    const padded = new Uint8Array(Math.ceil((t.length + 1) / 128) * 128).fill(32); padded.set(t); // hides the exact length
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, v.data, padded));
    const all = new Uint8Array(12 + c.length); all.set(iv); all.set(c, 12);
    return { id, data: b64(all) };
  }
  async function unlock(v, row) { // [key, value]
    const a = un64(row.data);
    return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12), additionalData: enc.encode(row.id) }, v.data, a.slice(12))));
  }
  return { open, lock, unlock };
})();
if (typeof module !== 'undefined') module.exports = Vault;
