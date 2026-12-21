// Henter en fil som ArrayBuffer. I enkeltfil-utgaven ligger filene som data:-adresser, og noen nettsider
// (claude.ai) blokkerer fetch() av dem. Da pakkes de ut direkte i stedet.
export async function bytes(url) {
  if (url.startsWith('data:')) {
    const s = atob(url.slice(url.indexOf(',') + 1)), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out.buffer;
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.arrayBuffer();
}
