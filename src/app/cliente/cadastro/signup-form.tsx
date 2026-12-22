'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { MailCheck, ShieldCheck } from 'lucide-react';
import { completeClientSignup, sendClientSignupCode } from './actions';
import { Notice, cn } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { maskPhoneInput } from '@/lib/format';

export function ClientSignupForm() {
  const [sendState, sendAction] = useActionState(sendClientSignupCode, null);
  const [verifyState, verifyAction] = useActionState(completeClientSignup, null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'form' | 'code'>('form');
  const [devCode, setDevCode] = useState<string | null>(null);

  useEffect(() => {
    if (sendState?.ok && sendState.verifyId) {
      setStep('code');
      setDevCode(sendState.devCode ?? null);
      setCode('');
    }
  }, [sendState]);

  if (step === 'code' && sendState?.verifyId) {
    return (
      <form action={verifyAction} className="space-y-4" noValidate data-testid="client-signup-code-form">
        <input type="hidden" name="verifyId" value={sendState.verifyId} />
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="name" value={name} />
        <input type="hidden" name="phone" value={phone} />
        <input type="hidden" name="password" value={password} />
        {verifyState && !verifyState.ok && <Notice error={verifyState.code} />}
        <div className="flex items-start gap-2.5 rounded-xl bg-sage/10 px-4 py-3 text-sm text-ink/70">
          <MailCheck size={18} className="mt-0.5 shrink-0 text-sage" aria-hidden="true" />
          <span>
            Enviamos um código de 6 dígitos para <strong>{email}</strong>. Ele expira em 15 minutos.
          </span>
        </div>
        {devCode && (
          <div className="rounded-xl border border-copper/30 bg-copper/10 px-4 py-3 text-sm text-[#7a4a2e]">
            <strong>Modo desenvolvimento:</strong> seu código é <span className="font-mono text-base font-bold tracking-widest">{devCode}</span>
          </div>
        )}
        <div>
          <label htmlFor="client-signup-code" className="label">Código recebido por e-mail *</label>
          <input
            id="client-signup-code"
            className="input text-center font-mono text-xl font-bold tracking-[0.4em]"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            autoFocus
            required
          />
        </div>
        <SubmitButton pendingLabel="Criando conta…" className="w-full px-6 py-3" data-testid="client-signup-confirm">
          <ShieldCheck size={16} aria-hidden="true" /> Criar minha conta
        </SubmitButton>
        <button
          type="button"
          className="btn-ghost w-full justify-center text-xs"
          onClick={() => {
            setStep('form');
            setDevCode(null);
            setCode('');
          }}
        >
          Corrigir dados
        </button>
      </form>
    );
  }

  return (
    <form action={sendAction} className="space-y-4" noValidate data-testid="client-signup-form">
      {sendState && !sendState.ok && <Notice error={sendState.code} />}
      <div>
        <label htmlFor="cs-name" className="label">Nome completo *</label>
        <input id="cs-name" name="name" className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" placeholder="Como quer ser chamado(a)" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cs-email" className="label">E-mail *</label>
          <input id="cs-email" name="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="voce@email.com" />
        </div>
        <div>
          <label htmlFor="cs-phone" className="label">WhatsApp (opcional)</label>
          <input id="cs-phone" name="phone" type="tel" inputMode="tel" className="input" value={phone} onChange={(e) => setPhone(maskPhoneInput(e.target.value))} autoComplete="tel" placeholder="(11) 98765-4321" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="cs-password" className="label">Senha *</label>
          <input id="cs-password" name="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" placeholder="Mínimo de 8 caracteres" />
        </div>
        <div>
          <label htmlFor="cs-confirm" className="label">Confirme a senha *</label>
          <input id="cs-confirm" name="confirm" type="password" className={cn('input', confirm && confirm !== password && 'border-red-300')} value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" placeholder="Repita a senha" />
        </div>
      </div>
      <SubmitButton pendingLabel="Enviando código…" className="w-full px-6 py-3" data-testid="client-signup-send">
        Receber código por e-mail
      </SubmitButton>
      <p className="text-center text-xs leading-relaxed text-ink/50">
        Já tem conta? <Link href="/cliente/entrar" className="link">Entrar</Link>. Os agendamentos que você já fez com este e-mail serão vinculados à sua conta.
      </p>
    </form>
  );
}
