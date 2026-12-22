'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Slot } from '@/lib/types';
import { formatTime } from '@/lib/datetime';
import { cn } from '@/components/ui';

export interface SlotsRequest {
  date: string;
  serviceId: string;
  professionalId?: string | null;
  establishmentId?: string;
  excludeAppointmentId?: string | null;
  excludeToken?: string | null;
}

/** Busca horários disponíveis em /api/public/slots ou /api/panel/slots. */
export function useSlots(
  endpoint: '/api/public/slots' | '/api/panel/slots',
  payload: SlotsRequest | null,
  enabled: boolean,
) {
  const key = payload ? JSON.stringify(payload) : '';
  const [state, setState] = useState<{ loading: boolean; slots: Slot[]; error: string | null }>({
    loading: false,
    slots: [],
    error: null,
  });

  useEffect(() => {
    if (!enabled || !payload) {
      setState({ loading: false, slots: [], error: null });
      return;
    }
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: key,
    })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setState({ loading: false, slots: [], error: json.code ?? 'DADOS_INVALIDOS' });
          return;
        }
        setState({ loading: false, slots: (json.slots ?? []) as Slot[], error: null });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, slots: [], error: 'FALHA_CONEXAO' });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint, key, enabled]);

  return state;
}

export function slotKey(slot: { professional_id: string; starts_at: string }): string {
  return `${slot.professional_id}|${new Date(slot.starts_at).toISOString()}`;
}

export function SlotsList({
  loading,
  slots,
  error,
  timeZone,
  selectedKey,
  onSelect,
  professionals,
  emptyLabel = 'Nenhum horário livre nesta data.',
}: {
  loading: boolean;
  slots: Slot[];
  error: string | null;
  timeZone: string;
  selectedKey?: string | null;
  onSelect: (slot: Slot) => void;
  professionals?: { id: string; name: string }[];
  emptyLabel?: string;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots) {
      const list = map.get(s.professional_id) ?? [];
      list.push(s);
      map.set(s.professional_id, list);
    }
    return Array.from(map.entries()).map(([profId, list]) => ({
      profId,
      name: professionals?.find((p) => p.id === profId)?.name ?? 'Profissional',
      slots: list.sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()),
    }));
  }, [slots, professionals]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-mist px-4 py-3 text-sm text-ink/55">
        <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Buscando horários livres…
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
        Não foi possível carregar os horários agora. Tente novamente.
      </div>
    );
  }
  if (groups.length === 0) {
    return <div className="rounded-xl border border-dashed border-ink/15 bg-mist/60 px-4 py-4 text-sm text-ink/55">{emptyLabel}</div>;
  }

  const multi = groups.length > 1 || (professionals && professionals.length > 0 && groups.length > 0);

  return (
    <div className="space-y-4" data-testid="slots-list">
      {groups.map((g) => (
        <div key={g.profId}>
          {multi && <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink/45">{g.name}</p>}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {g.slots.map((s) => {
              const k = slotKey(s);
              const active = selectedKey === k;
              return (
                <button
                  key={k}
                  type="button"
                  data-testid={`slot-${formatTime(s.starts_at, timeZone)}`}
                  data-slot-professional={s.professional_id}
                  data-slot-start={new Date(s.starts_at).toISOString()}
                  aria-pressed={active}
                  onClick={() => onSelect(s)}
                  className={cn(
                    'rounded-xl border px-2 py-2.5 text-sm font-bold tabular-nums transition',
                    active
                      ? 'border-transparent bg-plum text-white shadow-soft'
                      : 'border-ink/10 bg-white text-ink hover:border-plum/40 hover:bg-plum/5',
                  )}
                >
                  {formatTime(s.starts_at, timeZone)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
