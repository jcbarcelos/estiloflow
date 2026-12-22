'use client';

import { useActionState } from 'react';
import { resendSignupCode, verifySignupAndCreate, restartSignup } from '../actions';
import { Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';

export function VerifyForm({ email, devCode }: { email: string; devCode?: string | null }) {
  const [state, action] = useActionState(verifySignupAndCreate, null);
  const [resendState, resendAction] = useActionState(resendSignupCode, null);
  const shownDevCode = resendState?.devCode ?? devCode ?? null;

  return (
    <div className="space-y-5">
      <Notice error={state && !state.ok ? state.code : null} />
      {resendState?.devCode && (
        <div className="rounded-xl border border-copper/30 bg-copper/10 px-4 py-3 text-sm text-[#7a4a2e]">
          <strong>Modo desenvolvimento:</strong> o novo código é <span className="font-mono text-base font-bold tracking-widest">{resendState.devCode}</span>
        </div>
      )}
      {resendState?.ok && !resendState.devCode && <Notice ok={resendState.code} />}

      <form action={action} className="space-y-4">
        <div>
          <label htmlFor="code" className="label">Código recebido por e-mail *</label>
          <input
            id="code"
            name="code"
            required
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            defaultValue={shownDevCode ?? ''}
            placeholder="000000"
            className="input text-center font-mono text-2xl font-bold tracking-[0.4em]"
          />
          <p className="hint">
            Enviamos um código de 6 dígitos para <strong className="text-ink/70">{email}</strong>. Ele expira em 15 minutos.
            {shownDevCode ? ' No modo desenvolvimento o código aparece aqui e em /dev/emails.' : ''}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="password" className="label">Crie sua senha *</label>
            <input id="password" name="password" type="password" required minLength={8} className="input" placeholder="Mínimo de 8 caracteres" autoComplete="new-password" />
          </div>
          <div>
            <label htmlFor="confirm" className="label">Confirme a senha *</label>
            <input id="confirm" name="confirm" type="password" required minLength={8} className="input" placeholder="Repita a senha" autoComplete="new-password" />
          </div>
        </div>
        <SubmitButton pendingLabel="Criando seu estabelecimento…" className="w-full px-6 py-3">
          Confirmar e-mail e criar minha conta
        </SubmitButton>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/8 pt-4 text-sm">
        <form action={resendAction}>
          <SubmitButton variant="ghost" size="sm" pendingLabel="Reenviando…">Reenviar código</SubmitButton>
        </form>
        <form action={restartSignup}>
          <SubmitButton variant="ghost" size="sm" pendingLabel="Voltando…">Usar outro e-mail</SubmitButton>
        </form>
      </div>
    </div>
  );
}
