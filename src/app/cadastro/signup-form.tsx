'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { startSignup } from './actions';
import { Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { formatBRL } from '@/lib/format';

interface PlanOption {
  slug: string;
  name: string;
  description: string;
  price_cents: number;
  trial_days: number;
}

export function SignupForm({ plans, defaultPlan }: { plans: PlanOption[]; defaultPlan: string }) {
  const [state, action] = useActionState(startSignup, null);

  return (
    <form action={action} className="space-y-5" noValidate>
      <Notice error={state && !state.ok ? state.code : null} />

      <fieldset>
        <legend className="label">Plano escolhido</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {plans.map((plan) => (
            <label
              key={plan.slug}
              className="relative flex cursor-pointer items-start gap-3 rounded-2xl border border-ink/12 bg-white p-4 transition has-checked:border-plum has-checked:bg-plum/4 has-checked:ring-2 has-checked:ring-plum/15"
            >
              <input type="radio" name="plan" value={plan.slug} defaultChecked={plan.slug === defaultPlan} className="mt-1 accent-[#5B2A4E]" />
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm font-extrabold text-ink">{plan.name}</span>
                  <span className="text-xs font-bold text-plum">{formatBRL(plan.price_cents)}/mês</span>
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-ink/55">{plan.description}</span>
                <span className="mt-1.5 inline-block rounded-full bg-sage/12 px-2 py-0.5 text-[10px] font-bold text-[#335647]">
                  {plan.trial_days} dias grátis no primeiro cadastro
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="name" className="label">Nome do estabelecimento *</label>
          <input id="name" name="name" required minLength={2} maxLength={120} className="input" placeholder="Ex.: Studio Aurora" autoComplete="organization" />
        </div>
        <div>
          <label htmlFor="document" className="label">CPF ou CNPJ *</label>
          <input id="document" name="document" required className="input" placeholder="Somente números" inputMode="numeric" autoComplete="off" />
          <p className="hint">Aceita CPF ou CNPJ (inclusive CNPJ alfanumérico).</p>
        </div>
        <div>
          <label htmlFor="phone" className="label">Telefone / WhatsApp *</label>
          <input id="phone" name="phone" required className="input" placeholder="(11) 98765-4321" inputMode="tel" autoComplete="tel" />
        </div>
        <div>
          <label htmlFor="email" className="label">E-mail *</label>
          <input id="email" name="email" type="email" required className="input" placeholder="voce@estabelecimento.com" autoComplete="email" />
          <p className="hint">Enviaremos um código para confirmar que este e-mail é seu.</p>
        </div>
        <div>
          <label htmlFor="instagram" className="label">Instagram</label>
          <input id="instagram" name="instagram" className="input" placeholder="@seuestabelecimento" autoComplete="off" />
        </div>
      </div>

      <div className="rounded-xl bg-mist px-4 py-3 text-xs leading-relaxed text-ink/55">
        Ao criar a conta você concorda com o uso dos seus dados para a gestão do estabelecimento e comunicações sobre a
        assinatura. O teste gratuito é concedido uma única vez por CPF/CNPJ.
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton pendingLabel="Enviando código…" className="px-6 py-3">
          Enviar código de verificação
        </SubmitButton>
        <Link href="/" className="btn-ghost">Voltar à página inicial</Link>
      </div>
      <p className="text-xs text-ink/45">
        Já tem uma conta? <Link href="/entrar" className="link">Entrar</Link>
      </p>
    </form>
  );
}
