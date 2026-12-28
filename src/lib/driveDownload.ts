// Only the caller's RLS-protected Storage client may handle a missing copy.
// A denial or a partial response must never trigger a second download.
const partBytes = 4 * 1024 * 1024;
const maxParts = 16;
export async function readDriveCopy(
  request: (index: number) => Promise<Response | null>,
  type: string,
  pause: (ms: number) => void
): Promise<Blob | null> {
  const blobs: Blob[] = [];
  let version = '', size = 0;
  for (let index = 0; index < maxParts; index++) {
    const response = await request(index);
    if (!response || response.status >= 500 || response.status === 404) {
      if (index !== 0) throw new Error('File transfer interrupted. Reopen the file.');
      pause(60000);
      return null;
    }
    if (response.status !== 200) {
      if (index === 0 && response.status === 409) {
        const detail = await response.json().catch(() => null);
        if (detail?.error === 'DRIVE_OFF') {
          pause(300000);
          return null;
        }
        if (detail?.error === 'NO_COPY') return null;
      }
      throw new Error('Private download not available.');
    }
    const v = response.headers.get('X-KSOL-Version');
    const n = Number(response.headers.get('X-KSOL-Size'));
    if (!v || !Number.isSafeInteger(n) || n < 1 || n > maxParts * partBytes ||
        (index > 0 && (v !== version || n !== size)))
      throw new Error('File changed. Reopen it.');
    if (response.headers.get('Content-Type')?.split(';')[0] !== 'application/octet-stream')
      throw new Error('Invalid private file response.');
    version = v;
    size = n;
    const part = await response.blob();
    if (part.size !== Math.min(partBytes, size - index * partBytes))
      throw new Error('Incomplete file.');
    blobs.push(part);
    if ((index + 1) * partBytes >= size) return new Blob(blobs, {type});
  }
  throw new Error('File too large.');
}
