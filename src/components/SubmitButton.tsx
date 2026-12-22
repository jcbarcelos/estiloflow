'use client';

import { useFormStatus } from 'react-dom';
import type { ButtonHTMLAttributes, MouseEvent } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  pendingLabel?: string;
  confirm?: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md';
}

const VARIANTS: Record<string, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  danger: 'btn-danger',
  ghost: 'btn-ghost',
};

/** Botão de envio com estado pendente e confirmação opcional. */
export function SubmitButton({
  children,
  pendingLabel = 'Salvando…',
  confirm,
  variant = 'primary',
  size = 'md',
  className = '',
  onClick,
  ...rest
}: Props) {
  const { pending } = useFormStatus();
  const cls = `${VARIANTS[variant]} ${size === 'sm' ? 'btn-sm' : ''} ${className}`.trim();

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    if (pending) {
      e.preventDefault();
      return;
    }
    if (confirm && !window.confirm(confirm)) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
  }

  return (
    <button type="submit" className={cls} disabled={pending || rest.disabled} onClick={handleClick} {...rest}>
      {pending ? pendingLabel : children}
    </button>
  );
}
