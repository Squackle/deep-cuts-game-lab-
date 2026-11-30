const bytes = value => Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
const decode = value => JSON.parse(new TextDecoder().decode(bytes(value)));
export async function authorizeOwner(request, env, fetchKeys=fetch) {
 const token=request.headers.get('cf-access-jwt-assertion');
 if (!token || token.length>8192 || !env.ACCESS_AUDIENCE || !env.OWNER_ALLOWLIST || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_ISSUER||'')) return false;
 try {
  const parts=token.split('.');if(parts.length!==3)return false;
  const [header, claims]=parts.slice(0,2).map(decode), now=Math.floor(Date.now()/1000);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||claims.iss!==env.ACCESS_ISSUER||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUDIENCE)||!Number.isFinite(claims.exp)||claims.exp<=now||claims.nbf>now||!claims.sub) return false;
  if(typeof claims.email!=='string'||!env.OWNER_ALLOWLIST.split(',').map(s=>s.trim().toLowerCase()).includes(claims.email.toLowerCase()))return false;
  const response=await fetchKeys(env.ACCESS_ISSUER+'/cdn-cgi/access/certs');
  if(!response.ok)return false;
  const jwk=(await response.json()).keys?.find(key=>key.kid===header.kid&&key.kty==='RSA');if(!jwk)return false;
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(parts[2]),new TextEncoder().encode(parts.slice(0,2).join('.')));
 }catch{return false;}
}
export async function digest(text){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');}
export async function authorizeReader(request, env) {
 const token=request.headers.get('authorization');
 if(!/^Bearer [a-zA-Z0-9_-]{43,128}$/.test(token||'')||!/^[\da-f]{64}$/.test(env.ANALYTICS_TOKEN_HASH||''))return false;
 const hash=await digest(token.slice(7));
 const encode=value=>new TextEncoder().encode(value);
 if(typeof crypto.subtle.timingSafeEqual==='function')return crypto.subtle.timingSafeEqual(encode(hash),encode(env.ANALYTICS_TOKEN_HASH));
 const key=await crypto.subtle.importKey('raw',crypto.getRandomValues(new Uint8Array(32)),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 const expected=await crypto.subtle.sign('HMAC',key,encode(env.ANALYTICS_TOKEN_HASH));
 return crypto.subtle.verify('HMAC',key,expected,encode(hash));
}
