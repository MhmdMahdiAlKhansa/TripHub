'use client';

import { useCallback, useEffect, useState } from 'react';

export interface StaffPanelLabels {
  working: string; error: string;
  emailTitle: string; emailNote: string; emailSent: string; emailQueued: string; emailFailed: string; emailNoFailed: string; emailTemplate: string; emailTo: string; emailAttempts: string; emailReason: string;
  featTitle: string; featNote: string; featOn: string; featOff: string; featAdd: string; featRemove: string;
}

const card = 'rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4';
const btn = 'min-h-11 rounded-full border border-[var(--border)] px-4 text-sm font-semibold disabled:opacity-60';

/** Support desk: how outgoing email is doing (read-only). */
export function EmailHealthPanel({ labels }: { labels: StaffPanelLabels }) {
  const [data, setData] = useState<null | 'error' | { counts: Record<string, number>; failed: Array<{ id: string; toEmail: string; template: string; attempts: number; lastError: string | null }> }>(null);
  useEffect(() => {
    fetch('/api/v1/admin/email', { credentials: 'same-origin' })
      .then(async (r) => setData(r.ok ? await r.json() : 'error'))
      .catch(() => setData('error'));
  }, []);
  if (!data) return <p className="text-[var(--muted)]">{labels.working}</p>;
  if (data === 'error') return <p role="alert">{labels.error}</p>;
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{labels.emailTitle}</h2>
      <p className="text-sm text-[var(--muted)]">{labels.emailNote}</p>
      <dl className="grid grid-cols-3 gap-3">
        {([['SENT', labels.emailSent], ['QUEUED', labels.emailQueued], ['FAILED', labels.emailFailed]] as const).map(([k, l]) => (
          <div key={k} className={card}><dt className="text-sm text-[var(--muted)]">{l}</dt><dd className="text-2xl font-bold">{data.counts[k] ?? 0}</dd></div>
        ))}
      </dl>
      {data.failed.length === 0 ? <p className="text-[var(--muted)]">{labels.emailNoFailed}</p> : (
        <ul className="space-y-2">
          {data.failed.map((f) => (
            <li key={f.id} className={card}>
              <p className="font-semibold"><span dir="ltr">{f.toEmail}</span> · {f.template}</p>
              <p className="text-sm text-[var(--muted)]">{labels.emailAttempts}: {f.attempts}{f.lastError ? ` · ${labels.emailReason}: ${f.lastError}` : ''}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface L { id: string; title: string | null; city: string | null; featured: boolean }

/** Support desk: choose which experiences are featured on the home page. */
export function FeaturedPanel({ labels }: { labels: StaffPanelLabels }) {
  const [rows, setRows] = useState<L[] | null>(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const r = await fetch('/api/v1/public/listings?limit=50', { credentials: 'same-origin' }).catch(() => null);
    if (!r?.ok) return setRows([]);
    setRows(((await r.json()) as { listings: L[] }).listings);
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function toggle(l: L) {
    setMsg('');
    const r = await fetch(`/api/v1/admin/listings/${l.id}/feature`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ featured: !l.featured }) }).catch(() => null);
    if (!r?.ok) setMsg(labels.error);
    await load();
  }
  if (!rows) return <p className="text-[var(--muted)]">{labels.working}</p>;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{labels.featTitle}</h2>
      <p className="text-sm text-[var(--muted)]">{labels.featNote}</p>
      {msg ? <p role="alert">{msg}</p> : null}
      <ul className="space-y-2">
        {rows.map((l) => (
          <li key={l.id} className={`${card} flex items-center justify-between gap-3`}>
            <span><span className="font-semibold">{l.title}</span> <span className="text-sm text-[var(--muted)]">{l.city ?? ''}</span> · <span className="text-sm">{l.featured ? labels.featOn : labels.featOff}</span></span>
            <button className={btn} onClick={() => toggle(l)}>{l.featured ? labels.featRemove : labels.featAdd}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface StaffAdminLabels {
  title: string; note: string; email: string; role: string; roles: Record<string, string>; save: string; working: string; saved: string;
  twoStepOn: string; twoStepOff: string; none: string; error: string; errors: Record<string, string>;
  stepUpTitle: string; password: string; code: string; stepUpCta: string;
}

/** Administrators add, change or remove TripHub staff. Changing a role signs the person out everywhere. */
export function StaffAdminPanel({ labels }: { labels: StaffAdminLabels }) {
  const [rows, setRows] = useState<Array<{ id: string; email: string; name: string | null; role: string; twoStepEnabled: boolean }> | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<null | { email: string; role: string }>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch('/api/v1/admin/staff', { credentials: 'same-origin' }).catch(() => null);
    setRows(r?.ok ? ((await r.json()) as { staff: NonNullable<typeof rows> }).staff : []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function setRole(email: string, role: string) {
    setBusy(true); setMsg(null);
    const r = await fetch('/api/v1/admin/staff/role', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, role }) }).catch(() => null);
    setBusy(false);
    const j = r ? ((await r.json().catch(() => ({}))) as { code?: string; message?: { code?: string } }) : {};
    const code = j.code ?? j.message?.code;
    if (code === 'step_up_required') return setPending({ email, role });
    if (r?.ok) { setMsg({ ok: true, text: labels.saved }); setPending(null); await load(); return; }
    setMsg({ ok: false, text: labels.errors[code ?? ''] ?? labels.error });
  }

  async function stepUp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const code = String(f.get('code') ?? '').trim();
    const r = await fetch('/api/v1/auth/step-up', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: String(f.get('password') ?? ''), ...(code ? { code } : {}) }) }).catch(() => null);
    if (!r?.ok) return setMsg({ ok: false, text: labels.error });
    const p = pending; setPending(null);
    if (p) await setRole(p.email, p.role);
  }

  const field = 'mt-1 block min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3';
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">{labels.title}</h2>
      <p className="text-sm text-[var(--muted)]">{labels.note}</p>
      {msg ? <p role={msg.ok ? 'status' : 'alert'} className={`rounded-xl border px-4 py-3 ${msg.ok ? 'border-[var(--border)]' : 'border-red-500'}`}>{msg.text}</p> : null}
      {pending ? (
        <form onSubmit={stepUp} className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="font-semibold">{labels.stepUpTitle}</p>
          <label className="block">{labels.password}<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
          <label className="block">{labels.code}<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={32} dir="ltr" className={field} /></label>
          <button className={btn}>{labels.stepUpCta}</button>
        </form>
      ) : null}
      <form className="grid gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void setRole(String(f.get('email') ?? '').trim(), String(f.get('role') ?? 'SUPPORT')); }}>
        <label className="block">{labels.email}<input name="email" type="email" required dir="ltr" className={field} /></label>
        <label className="block">{labels.role}
          <select name="role" defaultValue="SUPPORT" className={field}>
            {['SUPPORT', 'VERIFIER', 'FINANCE', 'ADMIN'].map((r) => <option key={r} value={r}>{labels.roles[r]}</option>)}
          </select>
        </label>
        <button className={btn} disabled={busy}>{busy ? labels.working : labels.save}</button>
      </form>
      {!rows ? <p className="text-[var(--muted)]">{labels.working}</p> : rows.length === 0 ? <p className="text-[var(--muted)]">{labels.none}</p> : (
        <ul className="space-y-2">
          {rows.map((s) => (
            <li key={s.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <span><span className="font-semibold" dir="ltr">{s.email}</span>{s.name ? ` · ${s.name}` : ''}<span className="block text-sm text-[var(--muted)]">{labels.roles[s.role] ?? s.role} · {s.twoStepEnabled ? labels.twoStepOn : labels.twoStepOff}</span></span>
              <span className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`role-${s.id}`}>{labels.role}</label>
                <select id={`role-${s.id}`} defaultValue={s.role} className="min-h-11 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3" onChange={(e) => void setRole(s.email, e.target.value)}>
                  {['SUPPORT', 'VERIFIER', 'FINANCE', 'ADMIN', 'NONE'].map((r) => <option key={r} value={r}>{labels.roles[r]}</option>)}
                </select>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
