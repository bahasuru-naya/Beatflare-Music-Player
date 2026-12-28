export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  details?: string;
}

const MAX_LOGS = 80;
const recentLogs: LogEntry[] = [];

const SENSITIVE_PATTERNS: RegExp[] = [
  /([?&](?:key|api_key|apikey|token|access_token|auth|secret)=)[^&\s]+/gi,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi,
  /(AIza[0-9A-Za-z_-]{20,})/g,
];

export function redactSensitiveText(input: string): string {
  let out = input;
  for (const pattern of SENSITIVE_PATTERNS) {
    out = out.replace(pattern, (_match, prefix) =>
      typeof prefix === 'string' && !prefix.startsWith('AIza') ? `${prefix}[REDACTED]` : '[REDACTED]'
    );
  }
  return out;
}

export function getUserFriendlyErrorMessage(err: unknown, fallback = 'An unexpected error occurred.'): string {
  if (err instanceof DOMException) {
    if (err.name === 'AbortError') return 'The operation was canceled or timed out.';
    if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
      return 'Permission was denied by your browser or operating system.';
    }
    if (err.name === 'QuotaExceededError') {
      return 'Browser storage quota exceeded. Try clearing unused playlists or cached tracks.';
    }
    if (err.name === 'NotSupportedError' || err.name === 'EncodingError') {
      return 'This audio codec or format is not supported by your browser.';
    }
  }
  if (err instanceof Error) {
    return redactSensitiveText(err.message || fallback);
  }
  if (typeof err === 'string' && err.trim().length > 0) {
    return redactSensitiveText(err);
  }
  return fallback;
}

function record(level: LogLevel, scope: string, message: string, err?: unknown) {
  const safeMessage = redactSensitiveText(message);
  const details =
    err instanceof Error
      ? redactSensitiveText(`${err.name}: ${err.message}`)
      : err !== undefined
      ? redactSensitiveText(String(err))
      : undefined;

  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message: safeMessage,
    details,
  };

  recentLogs.unshift(entry);
  if (recentLogs.length > MAX_LOGS) {
    recentLogs.length = MAX_LOGS;
  }

  if (level === 'error') {
    console.error(`[Beatflare:${scope}] ${safeMessage}`, details ?? '');
  } else if (level === 'warn') {
    console.warn(`[Beatflare:${scope}] ${safeMessage}`, details ?? '');
  } else {
    console.info(`[Beatflare:${scope}] ${safeMessage}`, details ?? '');
  }
}

export const logger = {
  info: (scope: string, message: string) => record('info', scope, message),
  warn: (scope: string, message: string, err?: unknown) => record('warn', scope, message, err),
  error: (scope: string, message: string, err?: unknown) => record('error', scope, message, err),
  getRecentLogs: (): LogEntry[] => [...recentLogs],
  clearLogs: () => {
    recentLogs.length = 0;
  },
};
