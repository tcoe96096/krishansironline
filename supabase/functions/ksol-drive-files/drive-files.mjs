import { Buffer } from 'node:buffer';
// Server-only ES module. The only OAuth credential accepted belongs to the files account.
// Pass account pins and the key from trusted server configuration, never from a request.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const api = 'https://www.googleapis.com/drive/v3';
const uploads = 'https://www.googleapis.com/upload/drive/v3/files';
const folderType = 'application/vnd.google-apps.folder';
const blobType = 'application/octet-stream';
const meta = 'id,ownedByMe,shared,driveId,trashed,mimeType,parents,size,capabilities(canAddChildren)';
const maxBytes = 64 * 1024 * 1024;
const validID = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(s);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (cond, code) => { if (!cond) throw new Error(code); };
const isPin = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s);

export function accountPin(permissionId) {
  check(validID(permissionId), 'ACCOUNT_ID_REQUIRED');
  return sha('ksol-drive-v1/' + permissionId);
}

function privateItem(m, id, type) {
  check(m?.id === id && m.ownedByMe === true && m.trashed === false &&
    m.shared === false && !m.driveId && m.mimeType === type, 'PRIVATE_ITEM_REQUIRED');
}

function checkSize(n) {
  check(Number.isSafeInteger(n) && n > 0 && n <= maxBytes, 'SIZE_OUT_OF_RANGE');
}

// The backend must resolve objectId and version from its own records.
// authorize must re-check caller rights on each operation, including downloads.
export function createFileStore({filesPin, backupPin, folderId, filesToken, key, authorize,
  standardTierConfirmed, reserveBytes = 1024 ** 3, writesEnabled = false}) {
  check(isPin(filesPin) && isPin(backupPin) && filesPin !== backupPin, 'TWO_DISTINCT_ACCOUNTS_REQUIRED');
  check(validID(folderId) && folderId !== 'root' && typeof filesToken === 'function' &&
    typeof authorize === 'function', 'SERVER_SETUP_REQUIRED');
  check(key instanceof Uint8Array && key.length === 32, 'DEDICATED_KEY_REQUIRED');
  check(standardTierConfirmed === true && Number.isSafeInteger(reserveBytes) && reserveBytes >= 0,
    'QUOTA_SETUP_REQUIRED');
  const secret = Buffer.from(key);

  async function connect() {
    let token;
    try { token = await filesToken(); } catch { throw new Error('FILES_LOGIN_REQUIRED'); }
    check(typeof token === 'string' && token.length > 0 && !/\s/.test(token), 'FILES_LOGIN_REQUIRED');
    async function request(url, init = {}) {
      let r;
      try {
        r = await fetch(url, {...init, redirect:'error', cache:'no-store',
          signal:AbortSignal.timeout(120000),
          headers:{...init.headers, Authorization:'Bearer ' + token}});
      } catch { throw new Error('DRIVE_UNAVAILABLE'); }
      check(r.status === 200 || r.status === 201, 'DRIVE_REQUEST_DENIED');
      return r;
    }
    async function json(url, init) {
      const r = await request(url, init);
      try { return await r.json(); } catch { throw new Error('DRIVE_INVALID_RESPONSE'); }
    }
    const about = await json(api + '/about?fields=user(me,permissionId),storageQuota(limit,usage)');
    check(about.user?.me === true, 'UNVERIFIED_ACCOUNT');
    const actual = accountPin(about.user.permissionId);
    check(actual !== backupPin && actual === filesPin, 'WRONG_GOOGLE_ACCOUNT');
    const metadata = id => json(api + '/files/' + id + '?fields=' + meta);
    const folder = await metadata(folderId);
    privateItem(folder, folderId, folderType);
    return {request, json, metadata, quota:about.storageQuota, folder};
  }

  function capacity(conn, n) {
    checkSize(n);
    check(conn.folder.capabilities?.canAddChildren === true, 'FOLDER_READ_ONLY');
    const {limit,usage} = conn.quota || {};
    check([limit,usage].every(v => typeof v === 'string' && /^\d{1,24}$/.test(v)), 'QUOTA_UNKNOWN');
    const available = BigInt(limit) - BigInt(usage) - BigInt(reserveBytes);
    check(available >= BigInt(n + 28), 'LOW_DRIVE_SPACE');
    // Only send the usable balance, never the account identity or provider metadata.
    return Number(available > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : available);
  }

  async function access(actor, ref, action) {
    check(actor && validID(ref?.objectId) && Number.isSafeInteger(ref.version) && ref.version > 0,
      'INVALID_REFERENCE');
    const identity = Object.freeze({objectId:ref.objectId, version:ref.version});
    check(await authorize(actor, identity, action) === true, 'ACCESS_DENIED');
    return Buffer.from(JSON.stringify(['ksol-file-v1', filesPin, folderId, identity.objectId, identity.version]));
  }

  async function encryptedBytes(conn, id, size) {
    check(validID(id), 'INVALID_DRIVE_ID');
    const file = await conn.metadata(id);
    privateItem(file,id,blobType);
    check(file.parents?.length === 1 && file.parents[0] === folderId &&
      file.size === String(size + 28), 'OBJECT_MISMATCH');
    const r = await conn.request(api + '/files/' + id + '?alt=media');
    check(r.body, 'DOWNLOAD_FAILED');
    const buf = Buffer.alloc(size+28);
    let used = 0;
    for await (const part of r.body) {
      check(used + part.length <= buf.length, 'EXCESS_BYTES');
      buf.set(part, used);
      used += part.length;
    }
    check(used === buf.length, 'SHORT_READ');
    return buf;
  }

  return Object.freeze({
    // Administrator-only server call. No Drive write.
    async preflight(bytes) {
      const conn = await connect();
      const usableBytes = capacity(conn,bytes);
      return {separateAccount:true, privateFolder:true, fits:true, usableBytes, writesEnabled:writesEnabled === true};
    },

    async put(actor, ref, bytes) {
      check(writesEnabled === true, 'WRITES_DISABLED');
      check(bytes instanceof Uint8Array, 'BINARY_REQUIRED');
      checkSize(bytes.byteLength);
      const input = Buffer.from(bytes);
      const aad = await access(actor, ref, 'write');
      const conn = await connect();
      capacity(conn, input.length);
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', secret, iv);
      cipher.setAAD(aad);
      const payload = Buffer.concat([iv,cipher.update(input),cipher.final(),cipher.getAuthTag()]);
      const session = await conn.request(uploads + '?uploadType=resumable&fields=id', {
        method:'POST',
        headers:{'Content-Type':'application/json','X-Upload-Content-Type':blobType,
          'X-Upload-Content-Length':String(payload.length)},
        body:JSON.stringify({parents:[folderId],name:ref.objectId+'-'+ref.version+'.bin',mimeType:blobType})
      });
      let url;
      try { url = new URL(session.headers.get('location')); } catch { throw new Error('INVALID_SESSION'); }
      check(url.origin + url.pathname === uploads && !url.username && !url.password &&
        url.searchParams.has('upload_id'), 'INVALID_SESSION');
      const {id} = await conn.json(url.href, {method:'PUT', headers:{'Content-Type':blobType}, body:payload});
      const verified = await encryptedBytes(conn, id, input.length);
      check(sha(verified) === sha(payload), 'VERIFY_FAILED');
      return {fileId:id, bytes:input.length, sha256:sha(input)};
    },

    async get(actor, ref, receipt) {
      const aad = await access(actor, ref, 'read');
      const {fileId,bytes,sha256} = receipt || {};
      checkSize(bytes);
      check(isPin(sha256), 'INVALID_RECEIPT');
      const conn = await connect();
      const data = await encryptedBytes(conn, fileId, bytes);
      const decipher = createDecipheriv('aes-256-gcm',secret,data.subarray(0,12));
      decipher.setAAD(aad);
      decipher.setAuthTag(data.subarray(-16));
      let out;
      try { out = Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]); }
      catch { throw new Error('DECRYPTION_FAILED'); }
      check(sha(out) === sha256, 'CONTENT_MISMATCH');
      return out;
    }
  });
}
