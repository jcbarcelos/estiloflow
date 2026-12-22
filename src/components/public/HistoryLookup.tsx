'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, MailCheck, Search } from 'lucide-react';
import { errorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/datetime';
import { formatBRL } from '@/lib/format';

interface HistoryItem {
  id: string;
  status: string;
  starts_at: string;
  service_name: string;
  price_cents: number;
  covered_by_club: boolean;
  professional_name: string;
  manage_url: string | null;
  establishment: { name: string; timezone: string; slug: string } | null;
}

function statusLabel(status: string): string {
  return status === 'scheduled' ? 'Agendado' : status === 'completed' ? 'Concluído' : status === 'canceled' ? 'Cancelado' : 'Não compareceu';
}

export function HistoryLookup() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [verifyId, setVerifyId] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<HistoryItem[] | null>(null);

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError('Informe um e-mail válido.');
    setBusy(true);
    try {
      const res = await fetch('/api/public/codes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'history_lookup', email: email.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setError(errorMessage(json.code, 'Não foi possível enviar o código.'));
      setVerifyId(json.verifyId);
      setDevCode(json.devCode ?? null);
      setCode('');
    } catch {
      setError('Falha de conexão. Tente novamente.');
    }
    setBusy(false);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!verifyId) return;
    if (!/^\d{6}$/.test(code.trim())) return setError('Digite o código de 6 dígitos.');
    setBusy(true);
    try {
      const res = await fetch('/api/public/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), verifyId, code: code.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setError(errorMessage(json.code, 'Não foi possível consultar o histórico.'));
      setResults((json.bookings ?? []) as HistoryItem[]);
    } catch {
      setError('Falha de conexão. Tente novamente.');
    }
    setBusy(false);
  }

  if (results) {
    return (
      <div data-testid="history-results">
        <p className="text-sm text-ink/60">
          Encontramos <strong className="text-ink">{results.length}</strong> agendamento(s) para <strong className="text-ink">{email.trim()}</strong>.
        </p>
        {results.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-ink/15 bg-mist/60 px-4 py-4 text-sm text-ink/55">
            Nenhum agendamento encontrado com este e-mail. Se você agendou com outro e-mail, tente novamente com ele.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {results.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/8 bg-white p-4 shadow-soft">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-ink">{b.service_name} · {b.establishment?.name ?? 'Estabelecimento'}</p>
                  <p className="mt-0.5 text-xs text-ink/55">
                    {b.establishment ? formatDateTime(b.starts_at, b.establishment.timezone) : b.starts_at} · {b.professional_name}
                    {' · '}{statusLabel(b.status)}{!b.covered_by_club ? ` · ${formatBRL(b.price_cents)}` : ' · Clube'}
                  </p>
                </div>
                {b.manage_url ? (
                  <Link href={b.manage_url} className="btn-primary btn-sm" data-testid="history-manage-link">
                    Gerenciar agendamento
                  </Link>
                ) : (
                  <span className="text-xs font-semibold text-ink/40">{statusLabel(b.status)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setResults(null);
              setVerifyId(null);
              setDevCode(null);
              setCode('');
              router.refresh();
            }}
            className="btn-secondary btn-sm"
          >
            Consultar outro e-mail
          </button>
          <Link href="/meus-agendamentos" className="btn-ghost btn-sm">Ver links salvos neste navegador</Link>
        </div>
      </div>
    );
  }

  if (verifyId) {
    return (
      <form onSubmit={verify} className="space-y-4" noValidate data-testid="history-code-form">
        {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div>}
        <div className="flex items-start gap-2.5 rounded-xl bg-sage/10 px-4 py-3 text-sm text-ink/70">
          <MailCheck size={18} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
          <span>Enviamos um código de 6 dígitos para <strong>{email.trim()}</strong>.</span>
        </div>
        {devCode && (
          <div className="rounded-xl border border-copper/30 bg-copper/10 px-4 py-3 text-sm text-[#7a4a2e]">
            <strong>Modo desenvolvimento:</strong> seu código é <span className="font-mono text-base font-bold tracking-widest">{devCode}</span>
          </div>
        )}
        <div>
          <label htmlFor="history-code" className="label">Código recebido por e-mail *</label>
          <input
            id="history-code"
            className="input text-center font-mono text-xl font-bold tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            autoFocus
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="btn-primary px-5" data-testid="history-verify">
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />} Consultar histórico
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setVerifyId(null);
              setDevCode(null);
              setCode('');
              setError(null);
            }}
            className="btn-ghost"
          >
            Trocar e-mail
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} className="space-y-4" noValidate data-testid="history-email-form">
      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div>}
      <div>
        <label htmlFor="history-email" className="label">E-mail usado no agendamento *</label>
        <input
          id="history-email"
          type="email"
          className="input"
          placeholder="voce@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
        <p className="hint">Enviaremos um código para confirmar que o e-mail é seu. Você verá todo o seu histórico e poderá gerenciar os próximos horários.</p>
      </div>
      <button type="submit" disabled={busy} className="btn-primary px-5" data-testid="history-send-code">
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <MailCheck size={16} aria-hidden="true" />} Receber código por e-mail
      </button>
    </form>
  );
}
