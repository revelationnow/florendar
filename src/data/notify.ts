import { Capacitor } from '@capacitor/core'
import { toast } from '../ui/ui'
import { today } from './dates'
import { getState, subscribe } from './store'
import { remindersFrom, type Reminder } from './tasks'

/**
 * Android: reminders are handed to the system, so they arrive with the app closed.
 * Browsers: there is no server to push from, so they arrive only while the planner is open in a tab or window.
 *           Anything missed is shown the next time it opens.
 */
export type Permission = 'granted' | 'denied' | 'ask' | 'none'
const native = Capacitor.isNativePlatform()
const plugin = () => import('@capacitor/local-notifications').then((m) => ({ N: m.LocalNotifications }))

let openTask: (id: string | null) => void = () => {}

export async function permission(): Promise<Permission> {
  if (native) {
    const { display } = await (await plugin()).N.checkPermissions()
    return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'ask'
  }
  if (typeof Notification === 'undefined') return 'none'
  return Notification.permission === 'default' ? 'ask' : Notification.permission
}

/** Call from a tap. Never asks twice: once denied, only the system settings can change it. */
export async function askPermission(): Promise<Permission> {
  const now = await permission()
  if (now !== 'ask') return now
  try {
    if (native) await (await plugin()).N.requestPermissions()
    else await Notification.requestPermission()
  } catch { /* some embedded pages refuse */ }
  void plan()
  return permission()
}

export async function exactTimes(): Promise<boolean> {
  if (!native) return true
  return (await (await plugin()).N.checkExactNotificationSetting()).exact_alarm === 'granted'
}
export const openExactTimes = async () => { await (await plugin()).N.changeExactNotificationSetting() }

/** Android wants a number; the same reminder always gets the same one. */
export const numberFor = (key: string) => ([...key].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7) & 0x7fffffff) || 1

async function plan() {
  if (!native || (await permission()) !== 'granted') return
  const { N } = await plugin()
  const list = remindersFrom(getState(), Date.now(), today()).slice(0, 60)
  const wanted = new Set(list.map((r) => numberFor(r.key)))
  const stale = (await N.getPending()).notifications.filter((n) => !wanted.has(n.id)).map(({ id }) => ({ id }))
  if (stale.length) await N.cancel({ notifications: stale })
  if (!list.length) return
  const isExactNotification = await exactTimes()
  await N.schedule({
    notifications: list.map((r) => ({
      id: numberFor(r.key), title: r.title, body: r.body, channelId: 'reminders', extra: { taskId: r.taskId },
      schedule: { at: new Date(r.at), allowWhileIdle: true }, isExactNotification,
    })),
  })
}

const SEEN = 'planner.reminded'
/** Shows what came due since the last look, once across tabs. */
function check() {
  const now = Date.now()
  let last = now
  try { last = Number(localStorage.getItem(SEEN)) || now; localStorage.setItem(SEEN, String(now)) } catch { /* only affects catching up */ }
  // Nothing older than half a day: by then it is on the late list anyway.
  const due = remindersFrom(getState(), Math.max(last, now - 12 * 3_600_000), today()).filter((r) => r.at <= now)
  if (!due.length) return
  if (due.length > 1 && now - last > 60_000) return toast(`${due.length} reminders came up while you were away`)
  due.forEach(show)
}
function show(r: Reminder) {
  if (document.visibilityState === 'visible') toast(`${r.title}. ${r.body}`)
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const options = { body: r.body, tag: r.key, icon: './icon-192.png', data: { taskId: r.taskId } }
  // Chrome on Android only allows the service worker to show one.
  const direct = () => { const n = new Notification(r.title, options); n.onclick = () => { focus(); openTask(r.taskId); n.close() } }
  const sw = navigator.serviceWorker?.controller ? navigator.serviceWorker.ready : null
  if (sw) sw.then((x) => x.showNotification(r.title, options)).catch(() => {})
  else try { direct() } catch { /* not supported here; the message in the page was shown */ }
}

export function startReminders(open: (taskId: string | null) => void) {
  openTask = open
  if (native) {
    let k: ReturnType<typeof setTimeout>
    const soon = () => { clearTimeout(k); k = setTimeout(() => void plan().catch(() => toast("Reminders couldn't be set")), 800) }
    void plugin().then(({ N }) => {
      void N.createChannel({ id: 'reminders', name: 'Reminders', description: 'Tasks, deadlines and the evening nudge', importance: 4 })
      void N.addListener('localNotificationActionPerformed', (e) => open(e.notification.extra?.taskId ?? null))
    })
    subscribe(soon)
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && soon())
    soon()
    return
  }
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open-task') open(e.data.taskId) })
  setTimeout(check, 1500)
  setInterval(check, 15_000)
}
