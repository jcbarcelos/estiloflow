'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { BellRing, Check, Clock, LogOut, Plus, RotateCcw, Trash2, UserPlus } from 'lucide-react';
import { addQueueAction, removeQueueAction, updateQueueAction } from '@/app/painel/fila/actions';
import { Notice } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { maskPhoneInput } from '@/lib/format';

export interface QueueOption {
  id: string;
  name: string;
}

export function QueueAddForm({
  services,
  professionals,
  fixedProfessionalId = null,
  disabled = false,
}: {
  services: QueueOption[];
  professionals: QueueOption[];
  fixedProfessionalId?: string | null;
  disabled?: boolean;
}) {
  const [state, action] = useActionState(addQueueAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [phone, setPhone] = useState('');
  const [clientName, setClientName] = useState('');

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      setPhone('');
      setClientName('');
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4" data-testid="queue-add-form">
      {state && !state.ok && <Notice error={state.code} />}
      {state?.ok && <Notice ok={state.code} />}
      {disabled && <Notice error="ACESSO_BLOQUEADO" />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="q-name" className="label">Nome do cliente *</label>
          <input
            id="q-name"
            name="client_name"
            className="input"
            placeholder="Quem acabou de chegar"
            value={clientName}
            onChange={(e) => setClientName(e.target.value)}
            disabled={disabled}
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="q-phone" className="label">WhatsApp / telefone</label>
          <input
            id="q-phone"
            name="client_phone"
            className="input"
            placeholder="(11) 98765-4321"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
            disabled={disabled}
          />
        </div>
        <div>
          <label htmlFor="q-service" className="label">Serviço desejado</label>
          <select id="q-service" name="service_id" className="input" defaultValue="" disabled={disabled}>
            <option value="">A definir</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-professional" className="label">Profissional</label>
          {fixedProfessionalId ? (
            <input className="input" value={professionals[0]?.name ?? ''} readOnly disabled />
          ) : (
            <select id="q-professional" name="professional_id" className="input" defaultValue="" disabled={disabled}>
              <option value="">Qualquer um disponível</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="q-notes" className="label">Observações</label>
          <input id="q-notes" name="notes" className="input" placeholder="Ex.: aguardando vaga para corte + barba" maxLength={300} disabled={disabled} />
        </div>
      </div>
      <SubmitButton pendingLabel="Adicionando à fila…" disabled={disabled || clientName.trim().length < 2}>
        <UserPlus size={16} aria-hidden="true" /> Adicionar à fila
      </SubmitButton>
    </form>
  );
}

export function QueueRowActions({
  entryId,
  status,
  canDelete,
  disabled = false,
}: {
  entryId: string;
  status: string;
  canDelete: boolean;
  disabled?: boolean;
}) {
  const [state, action] = useActionState(updateQueueAction, null);
  const [removeState, removeAction] = useActionState(removeQueueAction, null);

  if (disabled) return null;

  return (
    <div className="no-print">
      {(state && !state.ok) || (removeState && !removeState.ok) ? (
        <Notice error={(state && !state.ok ? state.code : null) ?? (removeState && !removeState.ok ? removeState.code : null)} className="mb-2" />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {status === 'waiting' && (
          <>
            <form action={action}>
              <input type="hidden" name="entry_id" value={entryId} />
              <input type="hidden" name="status" value="in_service" />
              <SubmitButton pendingLabel="Chamando…" size="sm" confirm="Iniciar o atendimento desta pessoa agora?">
                <BellRing size={14} aria-hidden="true" /> Chamar / iniciar
              </SubmitButton>
            </form>
            <form action={action}>
              <input type="hidden" name="entry_id" value={entryId} />
              <input type="hidden" name="status" value="left" />
              <SubmitButton pendingLabel="Registrando…" variant="secondary" size="sm" confirm="Registrar que a pessoa desistiu / foi embora?">
                <LogOut size={14} aria-hidden="true" /> Desistiu
              </SubmitButton>
            </form>
          </>
        )}
        {status === 'in_service' && (
          <>
            <form action={action}>
              <input type="hidden" name="entry_id" value={entryId} />
              <input type="hidden" name="status" value="done" />
              <SubmitButton pendingLabel="Concluindo…" size="sm" confirm="Concluir o atendimento e liberar a pessoa da fila?">
                <Check size={14} aria-hidden="true" /> Concluir
              </SubmitButton>
            </form>
            <form action={action}>
              <input type="hidden" name="entry_id" value={entryId} />
              <input type="hidden" name="status" value="waiting" />
              <SubmitButton pendingLabel="Voltando…" variant="secondary" size="sm">
                <RotateCcw size={14} aria-hidden="true" /> Voltar para espera
              </SubmitButton>
            </form>
          </>
        )}
        {(status === 'done' || status === 'left') && (
          <form action={action}>
            <input type="hidden" name="entry_id" value={entryId} />
            <input type="hidden" name="status" value="waiting" />
            <SubmitButton pendingLabel="Reabrindo…" variant="secondary" size="sm">
              <Clock size={14} aria-hidden="true" /> Reabrir na fila
            </SubmitButton>
          </form>
        )}
        {canDelete && (
          <form action={removeAction}>
            <input type="hidden" name="entry_id" value={entryId} />
            <SubmitButton pendingLabel="Removendo…" variant="ghost" size="sm" confirm="Remover esta entrada da fila definitivamente?">
              <Trash2 size={14} aria-hidden="true" /> Remover
            </SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}
