'use client';

import { useActionState } from 'react';
import { acceptInvite } from './actions';
import { Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';

export function InviteForm({ token, email, hasAccount }: { token: string; email: string; hasAccount: boolean }) {
  const [state, action] = useActionState(acceptInvite, null);

  return (
    <form action={action} className="space-y-4" noValidate>
      <Notice error={state && !state.ok ? state.code : null} />
      <input type="hidden" name="token" value={token} />
      <div>
        <label htmlFor="invite-email" className="label">E-mail convidado</label>
        <input id="invite-email" value={email} readOnly disabled className="input" />
        <p className="hint">O convite é pessoal e só funciona com este e-mail.</p>
      </div>
      <div>
        <label htmlFor="password" className="label">{hasAccount ? 'Sua senha atual *' : 'Crie sua senha *'}</label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          className="input"
          placeholder="Mínimo de 8 caracteres"
          autoComplete={hasAccount ? 'current-password' : 'new-password'}
        />
        {hasAccount && (
          <p className="hint">Já existe uma conta com este e-mail. Informe a senha atual para vincular o convite a ela.</p>
        )}
      </div>
      <div>
        <label htmlFor="confirm" className="label">Confirme a senha *</label>
        <input id="confirm" name="confirm" type="password" required minLength={8} className="input" placeholder="Repita a senha" autoComplete={hasAccount ? 'current-password' : 'new-password'} />
      </div>
      <SubmitButton pendingLabel="Ativando seu acesso…" className="w-full px-6 py-3">
        Aceitar convite e entrar no modo profissional
      </SubmitButton>
    </form>
  );
}
