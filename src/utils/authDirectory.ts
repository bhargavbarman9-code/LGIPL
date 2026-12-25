import { ErpUser } from '../types/erp';

export interface LoginDirectoryEntry {
  lookupKey: string;
  userId: string;
  email: string;
  loginId: string;
  employeeCode: string;
  status: 'ACTIVE' | 'SUSPENDED';
  updatedAt: string;
}

const LOOKUP_KEY_REGEX = /^[a-z0-9_-]{2,64}$/;
const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Normalizes a typed Login ID or Employee Code into a safe Firestore document ID
 * matching `^[a-z0-9_-]{2,64}$` (e.g., "Manoj@2026" -> "manoj2026", "Nur2026 " -> "nur2026", "LUIT-EMP-004" -> "luit-emp-004").
 */
export function normalizeLookupKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 64);
}

export function isValidLookupKeyFormat(key: string): boolean {
  return LOOKUP_KEY_REGEX.test(key);
}

/**
 * Returns true ONLY for genuine email addresses with a valid domain and TLD
 * (e.g. "manoj@luitglobal.com", "lgipl@outlook.com").
 * Login IDs containing "@" without a domain TLD (e.g. "Manoj@2026", "Nur@2026")
 * correctly return false so they resolve through `/login_directory/{lookupKey}`.
 */
export function isEmailIdentifier(raw: string): boolean {
  const trimmed = raw.trim();
  return STRICT_EMAIL_REGEX.test(trimmed);
}

/**
 * Finds a matching employee in a local directory by exact Login ID, Email, Employee Code,
 * or normalized lookup key (handling case differences, extra spaces, or symbols like "@").
 */
export function findMatchingLocalUser(
  users: ErpUser[],
  rawIdentifier: string
): ErpUser | undefined {
  const trimmed = rawIdentifier.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  const normalizedKey = normalizeLookupKey(trimmed);

  return users.find(
    (u) =>
      u.loginId.trim().toLowerCase() === lower ||
      u.email.trim().toLowerCase() === lower ||
      u.employeeCode.trim().toLowerCase() === lower ||
      (isValidLookupKeyFormat(normalizedKey) &&
        (normalizeLookupKey(u.loginId) === normalizedKey ||
          normalizeLookupKey(u.employeeCode) === normalizedKey))
  );
}

export function isCloudSyncedUserId(userId: string): boolean {
  const trimmed = (userId || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('emp-')) return false;
  if (trimmed === 'master-chairman-bhargav09') return false;
  return true;
}

/**
 * Builds minimal non-sensitive lookup documents for `/login_directory/{lookupKey}`
 * so any device can resolve an employee's Login ID or Employee Code to their email
 * without exposing `/users` PII.
 */
export function buildLoginDirectoryDocs(
  user: Pick<ErpUser, 'id' | 'email' | 'loginId' | 'employeeCode' | 'status'>,
  nowIso?: string
): LoginDirectoryEntry[] {
  const updatedAt = nowIso || new Date().toISOString();
  const cleanEmail = user.email.trim().toLowerCase();
  const cleanLoginId = user.loginId.trim();
  const cleanEmployeeCode = user.employeeCode.trim().toUpperCase();

  const candidateKeys = [
    normalizeLookupKey(cleanLoginId),
    normalizeLookupKey(cleanEmployeeCode),
  ];

  const uniqueKeys = Array.from(new Set(candidateKeys)).filter(isValidLookupKeyFormat);

  return uniqueKeys.map((lookupKey) => ({
    lookupKey,
    userId: user.id,
    email: cleanEmail,
    loginId: cleanLoginId,
    employeeCode: cleanEmployeeCode,
    status: user.status,
    updatedAt,
  }));
}

export function mapFirebaseAuthErrorToMessage(code?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Invalid User ID / Email or Password. Please verify your assigned LGIPL credentials (check for extra spaces or wrong case).';
    case 'auth/user-not-found':
      return 'Unrecognized LGIPL User ID or Email. Please ensure your account has been provisioned and synced by the Admin Chairman.';
    case 'auth/user-disabled':
      return 'This employee account has been disabled or suspended by the Admin Chairman.';
    case 'auth/too-many-requests':
      return 'Too many failed login attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Unable to reach LGIPL Cloud Authentication server. Please check your internet connection and retry.';
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists in Firebase Authentication.';
    case 'auth/invalid-email':
      return 'The email address format is invalid. Please enter a valid official email.';
    case 'auth/weak-password':
      return 'Password is too weak. Please use at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is disabled in Firebase Console. Please enable it under Authentication -> Sign-in method.';
    default:
      return 'Authentication failed. Please check your LGIPL credentials and try again.';
  }
}
