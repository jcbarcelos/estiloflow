import { Badge } from './ui';
import { appointmentStatusLabel, sourceLabel } from '@/lib/format';

export function StatusBadge({ status }: { status: string }) {
  const tone = status === 'scheduled' ? 'plum' : status === 'completed' ? 'sage' : status === 'no_show' ? 'amber' : 'neutral';
  return <Badge tone={tone}>{appointmentStatusLabel(status)}</Badge>;
}

export function SourceBadge({ source }: { source: string }) {
  return <Badge tone="copper">{sourceLabel(source)}</Badge>;
}

export function AccessPhaseBadge({ phase }: { phase: string }) {
  const map: Record<string, { tone: 'sage' | 'plum' | 'amber' | 'red' | 'neutral'; label: string }> = {
    trialing: { tone: 'plum', label: 'Teste grátis' },
    active: { tone: 'sage', label: 'Ativa' },
    grace: { tone: 'amber', label: 'Tolerância' },
    blocked: { tone: 'red', label: 'Bloqueada' },
    canceled: { tone: 'neutral', label: 'Cancelada' },
  };
  const item = map[phase] ?? { tone: 'neutral' as const, label: phase };
  return <Badge tone={item.tone}>{item.label}</Badge>;
}
