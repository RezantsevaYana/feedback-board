import { voterToken } from '@/shared/utils/voter'
import { TEXT } from '@/shared/constants/dict'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: Record<string, string[]> = {},
    /** Stable server-side marker — e.g. "login_required" / "no_access" on 403, see EnsureProjectPublished. */
    public reason: string | null = null,
    /** The whole error body, for the few screens that read more than the message (the private board's gate: `board.name`). */
    public body: Record<string, unknown> = {},
  ) {
    super(message)
  }

  /** First validation message for a field, e.g. errors.title[0]. */
  field(name: string): string | undefined {
    return this.errors[name]?.[0]
  }
}

/** Text to show the user for any error thrown by a request. */
export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : String(e)
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
  /** Service origin for cross-site calls (the widget). Omitted on the board: same origin, with session. */
  origin?: string
  /** Send X-Voter-Token. Off for the widget: a custom header would force a CORS preflight. */
  voter?: boolean
}

function cookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match?.[1] ? decodeURIComponent(match[1]) : null
}

// Sanctum SPA: every non-GET request from the board needs the XSRF cookie first.
let csrf: Promise<void> | null = null
function ensureCsrf(): Promise<void> {
  if (cookie('XSRF-TOKEN')) return Promise.resolve()
  csrf ??= fetch('/sanctum/csrf-cookie', { credentials: 'same-origin' }).then(() => undefined)
  return csrf
}

// A 403 without a reason means the role on the board doesn't allow it any more (changed in another window):
// the app subscribes here and reloads /me, so the buttons follow the real role (useRoleSync).
// 403 with a reason are the closed board's gate screens, they're handled where the board loads.
const forbiddenListeners = new Set<() => void>()
export function onForbidden(listener: () => void): () => void {
  forbiddenListeners.add(listener)
  return () => forbiddenListeners.delete(listener)
}

// HTTP core for the modules in api/*: components and stores call those modules, not this function.
export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (import.meta.env.VITE_DEMO === 'true') {
    const { demoRequest } = await import('@/demo/api')
    return demoRequest<T>(path, opts)
  }
  const method = opts.method ?? 'GET'
  const sameOrigin = !opts.origin
  const url = new URL(`/api${path}`, opts.origin ?? location.origin)
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (opts.voter ?? sameOrigin) headers['X-Voter-Token'] = voterToken()

  let body: BodyInit | undefined
  if (opts.body instanceof FormData) body = opts.body
  else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body)
    headers['Content-Type'] = 'application/json'
  }

  if (sameOrigin && method !== 'GET') {
    await ensureCsrf()
    const token = cookie('XSRF-TOKEN')
    if (token) headers['X-XSRF-TOKEN'] = token
  }

  let response: Response
  try {
    response = await fetch(url, { method, headers, body, credentials: sameOrigin ? 'same-origin' : 'omit' })
  } catch {
    throw new ApiError(0, TEXT.errors.network)
  }

  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 419) csrf = null
    if (response.status === 403 && sameOrigin && typeof data.reason !== 'string') forbiddenListeners.forEach((listener) => listener())
    const fallback = TEXT.errors[response.status as keyof typeof TEXT.errors] ?? TEXT.errors.generic
    throw new ApiError(
      response.status,
      response.status >= 500 ? fallback : (data.message ?? fallback),
      data.errors ?? {},
      typeof data.reason === 'string' ? data.reason : null,
      data,
    )
  }
  return data as T
}