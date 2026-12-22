'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { updateProfessionalProfile } from './actions';
import { Notice, Avatar } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { maskPhoneInput } from '@/lib/format';

export function ProfileForm({
  prof,
}: {
  prof: {
    first_name: string;
    last_name: string;
    whatsapp: string | null;
    bio: string;
    photo_url: string | null;
    email: string;
  };
}) {
  const [state, action] = useActionState(updateProfessionalProfile, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [whatsapp, setWhatsapp] = useState(maskPhoneInput(prof.whatsapp ?? ''));
  const [preview, setPreview] = useState<string | null>(prof.photo_url);
  const [firstName, setFirstName] = useState(prof.first_name);
  const [lastName, setLastName] = useState(prof.last_name);

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      // mantém os valores atuais no formulário após salvar
      setFirstName(prof.first_name);
      setLastName(prof.last_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) setPreview(URL.createObjectURL(file));
  }

  return (
    <form ref={formRef} action={action} className="space-y-5" data-testid="profile-form">
      {state && !state.ok && <Notice error={state.code} />}
      {state?.ok && <Notice ok={state.code} />}

      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={`${firstName} ${lastName}`} src={preview} size={76} className="ring-4 ring-mist" />
        <div>
          <label htmlFor="photo" className="btn-secondary btn-sm cursor-pointer">
            <Camera size={14} aria-hidden="true" /> Trocar foto
          </label>
          <input id="photo" name="photo" type="file" accept="image/png,image/jpeg,image/webp,image/avif" className="sr-only" onChange={onFile} />
          <p className="hint">PNG, JPEG, WebP ou AVIF até 4 MB. A foto aparece na sua página pública e no painel.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="first_name" className="label">Nome *</label>
          <input
            id="first_name"
            name="first_name"
            className="input"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            minLength={2}
            maxLength={60}
            autoComplete="given-name"
          />
        </div>
        <div>
          <label htmlFor="last_name" className="label">Sobrenome</label>
          <input
            id="last_name"
            name="last_name"
            className="input"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            maxLength={60}
            autoComplete="family-name"
          />
        </div>
        <div>
          <label htmlFor="whatsapp" className="label">WhatsApp</label>
          <input
            id="whatsapp"
            name="whatsapp"
            className="input"
            placeholder="(11) 98765-4321"
            inputMode="tel"
            value={whatsapp}
            onChange={(e) => setWhatsapp(maskPhoneInput(e.target.value))}
          />
        </div>
        <div>
          <label htmlFor="profile-email" className="label">E-mail de acesso</label>
          <input id="profile-email" className="input" value={prof.email} readOnly disabled />
          <p className="hint">Para alterar o e-mail de acesso, fale com o proprietário do estabelecimento.</p>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="bio" className="label">Biografia</label>
          <textarea
            id="bio"
            name="bio"
            rows={4}
            maxLength={600}
            className="input resize-y"
            defaultValue={prof.bio}
            placeholder="Conte um pouco da sua experiência, especialidades e estilo de atendimento."
          />
          <p className="hint">Aparece na sua apresentação dentro da página pública do estabelecimento.</p>
        </div>
      </div>

      <SubmitButton pendingLabel="Salvando perfil…" className="px-6" data-testid="save-profile">
        Salvar meu perfil
      </SubmitButton>
    </form>
  );
}
