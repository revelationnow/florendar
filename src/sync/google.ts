import { Capacitor, registerPlugin } from '@capacitor/core'

/**
 * Gets permission to use the planner's own hidden folder in the user's Google Drive, and nothing else there.
 * Android asks Google Play services, which renews quietly. Browsers use Google's token window, which only
 * opens on a click, so after about an hour a browser has to ask again.
 */
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const CLIENT_ID = document.querySelector<HTMLMetaElement>('meta[name="google-client-id"]')?.content.trim() ?? ''

export interface Token { value: string; until: number }
/** `ask`: the user has to press Connect again. `closed`: they backed out. */
export class SignInError extends Error {
  constructor(readonly kind: 'ask' | 'closed' | 'failed', detail = '') { super(detail || kind) }
}

interface GoogleAuthPlugin {
  authorize(o: { interactive: boolean; choose: boolean }): Promise<{ token: string }>
  forget(o: { token: string }): Promise<void>
}
const native = Capacitor.isNativePlatform() ? registerPlugin<GoogleAuthPlugin>('GoogleAuth') : null

/** The web version needs a client ID from Google, set when it is built. The Android app is known by its signature. */
export const canSync = !!native || (import.meta.env.MODE !== 'single' && !!CLIENT_ID)
export const quietRenewal = !!native

interface TokenReply { access_token?: string; expires_in?: number | string; scope?: string; error?: string; error_description?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string; login_hint?: string }): void }
interface GoogleScript {
  accounts: { oauth2: { initTokenClient(o: {
    client_id: string; scope: string; callback: (r: TokenReply) => void; error_callback: (e: { type?: string; message?: string }) => void
  }): TokenClient } }
}
const google = () => (globalThis as { google?: GoogleScript }).google

let script: Promise<void> | null = null
/** Loaded before the click, because a browser only allows the window straight after one. */
export function prepare(): Promise<void> {
  if (native || !canSync || google()?.accounts) return Promise.resolve()
  return (script ??= new Promise<void>((ok, no) => {
    const el = document.createElement('script')
    el.src = 'https://accounts.google.com/gsi/client'
    el.async = true
    el.onload = () => ok()
    el.onerror = () => { script = null; el.remove(); no(new SignInError('failed', "Google couldn't be reached.")) }
    document.head.append(el)
  }))
}

const HOUR = 3600
const lasting = (value: string, seconds: number): Token => ({ value, until: Date.now() + (seconds - 120) * 1000 })

/** Called from a tap. `email` skips the account list when this device was connected before. */
export async function signIn(email: string | null): Promise<Token> {
  if (native) return nativeToken(true, !email)
  await prepare()
  return new Promise<Token>((ok, no) => {
    google()!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error) no(new SignInError(r.error === 'access_denied' ? 'closed' : 'failed', r.error_description ?? r.error))
        else if (!r.access_token || !(r.scope ?? '').split(' ').includes(SCOPE)) no(new SignInError('failed', 'Google Drive access was not allowed.'))
        else ok(lasting(r.access_token, Number(r.expires_in) || HOUR))
      },
      error_callback: (e) => no(e.type === 'popup_closed' ? new SignInError('closed')
        : new SignInError('failed', e.type === 'popup_failed_to_open' ? 'Your browser blocked the Google window. Allow pop-ups for this page and try again.' : e.message)),
    }).requestAccessToken(email ? { prompt: '', login_hint: email } : { prompt: 'select_account' })
  })
}

/** Without bothering anyone. Fails with `ask` when that isn't possible. */
export const renew = (): Promise<Token> => native ? nativeToken(false, false) : Promise.reject(new SignInError('ask'))

/** Drops a token Google no longer accepts from the phone's own cache. */
export const forget = async (t: Token) => { await native?.forget({ token: t.value }).catch(() => {}) }

async function nativeToken(interactive: boolean, choose: boolean): Promise<Token> {
  try {
    const { token } = await native!.authorize({ interactive, choose })
    // Play services hands out a cached token of unknown age, so ask it again often. That is quick and quiet.
    return lasting(token, 600)
  } catch (e) {
    const { code, message } = e as { code?: string; message?: string }
    throw new SignInError(code === 'ASK' ? 'ask' : code === 'CLOSED' ? 'closed' : 'failed', message)
  }
}
