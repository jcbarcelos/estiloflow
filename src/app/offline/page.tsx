import Link from 'next/link';
import { BrandMark } from '@/components/ui';

export const metadata = { title: 'Sem conexão' };

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <BrandMark size={56} />
      <h1 className="mt-5 font-display text-2xl font-semibold">Você está sem conexão</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink/60">
        O EstiloFlow precisa de internet para carregar sua agenda e seus dados com segurança. Verifique sua conexão e tente
        novamente.
      </p>
      <Link href="/app" className="btn-primary mt-6">
        Tentar novamente
      </Link>
    </main>
  );
}
