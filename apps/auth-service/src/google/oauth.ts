import { createHash, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import type { GoogleProfile } from '../users/repository.js';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface GoogleClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface AuthorizationRequest {
  url: string;
  state: string;
  nonce: string;
  codeVerifier: string;
}

const random = () => randomBytes(32).toString('base64url');

export function createAuthorizationRequest(config: GoogleClientConfig): AuthorizationRequest {
  const state = random();
  const nonce = random();
  const codeVerifier = random();
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();

  return { url: url.toString(), state, nonce, codeVerifier };
}

const TokenResponse = z.object({ id_token: z.string() });

const IdTokenClaims = z.object({
  sub: z.string(),
  email: z.email(),
  email_verified: z.boolean(),
  name: z.string().optional(),
  picture: z.url().optional(),
  nonce: z.string(),
});

export class EmailNotVerifiedError extends Error {}

export async function exchangeCodeForProfile(
  config: GoogleClientConfig,
  params: { code: string; codeVerifier: string; nonce: string },
): Promise<GoogleProfile> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      code_verifier: params.codeVerifier,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
    }),
  });
  if (!response.ok) {
    throw new Error(`Google token endpoint ответил ${response.status}: ${await response.text()}`);
  }

  const { id_token } = TokenResponse.parse(await response.json());
  const { payload } = await jwtVerify(id_token, JWKS, {
    issuer: ISSUERS,
    audience: config.clientId,
  });
  const claims = IdTokenClaims.parse(payload);

  if (claims.nonce !== params.nonce) throw new Error('nonce в id_token не совпадает');
  if (!claims.email_verified) throw new EmailNotVerifiedError(claims.email);

  return {
    sub: claims.sub,
    email: claims.email,
    name: claims.name ?? claims.email,
    picture: claims.picture ?? null,
  };
}
