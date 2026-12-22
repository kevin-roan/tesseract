// Prints the build number after the highest one on App Store Connect (apps/mobile's app). Used by ios-build.sh.
//   node scripts/next-testflight-build.mjs <eas.json>    with ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_FILE set
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_FILE } = process.env;
const appId = JSON.parse(readFileSync(process.argv[2], 'utf8')).submit.production.ios.ascAppId;

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const claims = { iss: ASC_ISSUER_ID, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' };
const unsigned = `${encode({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${encode(claims)}`;
const key = createPrivateKey(readFileSync(ASC_KEY_FILE));
const signature = sign('sha256', Buffer.from(unsigned), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');

const url = `https://api.appstoreconnect.apple.com/v1/builds?filter[app]=${appId}&limit=200&sort=-uploadedDate`;
const response = await fetch(url, { headers: { Authorization: `Bearer ${unsigned}.${signature}` } });
if (!response.ok) throw new Error(`App Store Connect answered ${response.status}: ${await response.text()}`);
const { data } = await response.json();
console.log(Math.max(0, ...data.map((build) => Number.parseInt(build.attributes.version, 10) || 0)) + 1);
