'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { loginUser } from './actions';
import { Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginUser, null);

  return (
    <form action={action} className="space-y-4" noValidate>
      <Notice error={state && !state.ok ? state.code : null} />
      <input type="hidden" name="next" value={next ?? ''} />
      <div>
        <label htmlFor="email" className="label">E-mail</label>
        <input id="email" name="email" type="email" required className="input" placeholder="voce@email.com" autoComplete="email" />
      </div>
      <div>
        <label htmlFor="password" className="label">Senha</label>
        <input id="password" name="password" type="password" required className="input" placeholder="Sua senha" autoComplete="current-password" />
      </div>
      <SubmitButton pendingLabel="Entrando…" className="w-full px-6 py-3">
        Entrar
      </SubmitButton>
      <p className="text-center text-xs text-ink/50">
        Ainda não tem cadastro? <Link href="/cadastro" className="link">Criar conta de estabelecimento</Link>
      </p>
    </form>
  );
}
