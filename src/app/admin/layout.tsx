import type { ReactNode } from 'react';
import { AdminShell } from '@/components/shells/AdminShell';
import { requirePlatformAdminPage } from '@/lib/guards';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const ctx = await requirePlatformAdminPage();
  return <AdminShell email={ctx.email}>{children}</AdminShell>;
}
