import { SignJWT, jwtVerify } from 'jose';

export const ACCESS_TOKEN_COOKIE = 'tacker_at';
export const REFRESH_TOKEN_COOKIE = 'tacker_rt';
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

const ISSUER = 'tacker-auth';
const AUDIENCE = 'tacker';

export interface AccessTokenClaims {
  userId: string;
  sessionId: string;
}

const encoder = new TextEncoder();

export async function signAccessToken(claims: AccessTokenClaims, secret: string): Promise<string> {
  return new SignJWT({ sid: claims.sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(encoder.encode(secret));
}

/** Возвращает null для любого невалидного или просроченного токена. */
export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, encoder.encode(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
    });
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') return null;
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return null;
  }
}
