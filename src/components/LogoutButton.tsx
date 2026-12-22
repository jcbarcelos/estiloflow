import { LogOut } from 'lucide-react';

/** Botão de saída: POST para /auth/signout (funciona sem JavaScript). */
export function LogoutButton({ className = '' }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" className={className}>
      <button type="submit" className="btn-ghost w-full justify-start text-[13px]" data-testid="logout-button">
        <LogOut size={16} aria-hidden="true" />
        Sair
      </button>
    </form>
  );
}
