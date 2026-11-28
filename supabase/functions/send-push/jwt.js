// A signed token (JWT) made with the built-in Web Crypto, for Apple (ES256) and Google (RS256).
const ALGORITHMS = {
  ES256: { key: { name: 'ECDSA', namedCurve: 'P-256' }, sign: { name: 'ECDSA', hash: 'SHA-256' } },
  RS256: { key: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, sign: { name: 'RSASSA-PKCS1-v1_5' } },
};

export const base64Url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const encodeJson = value => base64Url(new TextEncoder().encode(JSON.stringify(value)));

// A private key pasted into a secrets box can arrive with its line breaks, with "\n" written out, or all on one line; each is accepted.
function pemBytes(pem) {
  const text = String(pem || '').replace(/\\n/g, '\n').replace(/-----(BEGIN|END)[^-]*-----/g, '').replace(/\s+/g, '');
  return Uint8Array.from(atob(text), c => c.charCodeAt(0));
}

export async function signJwt({ algorithm, pem, header = {}, claims }) {
  const { key, sign } = ALGORITHMS[algorithm];
  const privateKey = await crypto.subtle.importKey('pkcs8', pemBytes(pem), key, false, ['sign']);
  const unsigned = encodeJson({ alg: algorithm, typ: 'JWT', ...header }) + '.' + encodeJson(claims);
  const signature = await crypto.subtle.sign(sign, privateKey, new TextEncoder().encode(unsigned));
  return unsigned + '.' + base64Url(signature);
}
