// Teste de integração do banco: RPCs, RLS, isolamento entre tenants e regras
// de negócio. Requer o Supabase local rodando e .env.local preenchido.
// Uso: npm run test:db
import {
  adminClient,
  anonClient,
  userClient,
  assertEnv,
  makeCpf,
  makeCnpj,
  randomHex,
  spDateKey,
  addDaysKey,
  weekdayOfKey,
  localToIso,
} from './lib.mjs';

assertEnv();

const admin = adminClient();
const anon = anonClient();
const tag = randomHex(3);
const seed = Number.parseInt(tag, 16) % 900_000_000 + 100_000_000;
const password = 'Teste123!';
const results = [];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
const normIso = (v) => new Date(v).toISOString();
const startSet = (slots) => new Set((slots ?? []).map((x) => normIso(x.starts_at)));
const sameInstant = (a, b) => new Date(a).getTime() === new Date(b).getTime();
function expectError(res, code) {
  if (!res?.error) throw new Error(`esperava erro ${code}, mas a operação retornou sucesso`);
  if (!String(res.error.message).includes(code)) {
    throw new Error(`esperava erro ${code}, recebeu: ${res.error.message}`);
  }
}
async function step(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, error: e.message });
    console.error(`  ✗ ${name}\n      ${e.message}`);
  }
}
async function createAuthUser(email, fullName) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw new Error(`criar usuário ${email}: ${error.message}`);
  return data.user;
}

async function main() {
  console.log(`\nEstiloFlow — teste de banco (execução ${tag})\n`);
  const { data: plans } = await admin.from('plans').select('*').order('sort_order');
  const premium = plans.find((p) => p.slug === 'premium');
  const essencial = plans.find((p) => p.slug === 'essencial');
  assert(premium && essencial, 'planos seed ausentes');
  assert(premium.trial_days === 90 && premium.grace_days === 2, 'configuração de trial/grace inesperada');

  // ── Setup: dois estabelecimentos e usuários ────────────────────────────────
  const docA = makeCnpj(seed);
  const docB = makeCpf(seed + 3);
  const docD = makeCnpj(seed + 11);
  const emailA = `dona-${tag}@teste.local`;
  const emailB = `dono-${tag}@teste.local`;
  const emailPro = `pro-${tag}@teste.local`;

  const ownerAUser = await createAuthUser(emailA, 'Dona Ana');
  const ownerBUser = await createAuthUser(emailB, 'Seu Bruno');

  const { data: estA, error: errA } = await admin.rpc('create_establishment_for_owner', {
    p_user_id: ownerAUser.id,
    p_name: `Studio Ana ${tag}`,
    p_document: docA,
    p_document_type: 'cnpj',
    p_email: emailA,
    p_phone: '11987650001',
    p_instagram: '@studioana',
    p_plan_slug: 'premium',
    p_slug: null,
  });
  if (errA) throw new Error(`criar estabelecimento A: ${errA.message}`);
  const { data: estB, error: errB } = await admin.rpc('create_establishment_for_owner', {
    p_user_id: ownerBUser.id,
    p_name: `Barbearia Bruno ${tag}`,
    p_document: docB,
    p_document_type: 'cpf',
    p_email: emailB,
    p_phone: '11987650002',
    p_instagram: null,
    p_plan_slug: 'essencial',
    p_slug: null,
  });
  if (errB) throw new Error(`criar estabelecimento B: ${errB.message}`);

  const ownerA = (await userClient(emailA, password)).client;
  const ownerB = (await userClient(emailB, password)).client;
  const estAId = estA.establishment_id;
  const estBId = estB.establishment_id;
  const slugA = estA.slug;

  // Data alvo: próximo dia útil (seg–sáb) que não seja feriado cadastrado.
  const { data: holidays } = await admin.from('holidays').select('date').eq('establishment_id', estAId);
  const holidaySet = new Set((holidays ?? []).map((h) => h.date));
  let targetDate = addDaysKey(spDateKey(), 1);
  for (let i = 0; i < 15; i += 1) {
    const wd = weekdayOfKey(targetDate);
    if (wd >= 1 && wd <= 6 && !holidaySet.has(targetDate)) break;
    targetDate = addDaysKey(targetDate, 1);
  }
  const targetWeekday = weekdayOfKey(targetDate);

  // ── Cadastro, trial e guards de plano ──────────────────────────────────────
  let svc1;
  let svc2;
  let prof;
  let prof2;
  let clientId;
  let clientUnlimitedId;
  let clientCreditsId;

  console.log('Cadastro e plano');
  await step('teste grátis de 90 dias é concedido no primeiro cadastro', async () => {
    assert(estA.trial_granted === true, 'trial não concedido para A');
    const days = (new Date(estA.trial_ends_at).getTime() - Date.now()) / 86400000;
    assert(days > 89 && days <= 91, `trial deveria ter ~90 dias, tem ${days.toFixed(2)}`);
    assert(estA.slug.startsWith('studio-ana'), `slug inesperado: ${estA.slug}`);
  });

  await step('documento já cadastrado é recusado', async () => {
    const tmpUser = await createAuthUser(`tmp-${tag}@teste.local`, 'Tmp');
    const res = await admin.rpc('create_establishment_for_owner', {
      p_user_id: tmpUser.id,
      p_name: 'Outro Studio',
      p_document: docA,
      p_document_type: 'cnpj',
      p_email: `tmp-${tag}@teste.local`,
      p_phone: '11987650003',
      p_instagram: null,
      p_plan_slug: 'essencial',
      p_slug: null,
    });
    expectError(res, 'DOCUMENTO_JA_CADASTRADO');
    await admin.auth.admin.deleteUser(tmpUser.id);
  });

  await step('planos ativos são legíveis sem login (anon)', async () => {
    const { data, error } = await anon.from('plans').select('slug,name,price_cents'); // anon só tem SELECT em plans
    assert(!error, `erro: ${error?.message}`);
    assert(data.length >= 2 && data.some((p) => p.slug === 'premium'), 'planos não retornados');
  });

  await step('visitante não lê tabelas de tenant diretamente (anon)', async () => {
    const { data, error } = await anon.from('services').select('id').limit(1);
    assert(error || (data ?? []).length === 0, 'anon não deveria ler services');
    const r2 = await anon.from('establishments').select('id').limit(1);
    assert(r2.error || (r2.data ?? []).length === 0, 'anon não deveria ler establishments');
  });

  await step('contexto do proprietário A reflete trial premium', async () => {
    const { data, error } = await ownerA.rpc('get_my_context');
    assert(!error, error?.message);
    assert(data.platform_admin === false, 'não deveria ser admin');
    const m = data.memberships.find((x) => x.establishment_id === estAId);
    assert(m && m.role === 'owner', 'membership owner ausente');
    assert(m.access.phase === 'trialing' && m.access.allowed === true, `fase: ${m.access.phase}`);
    assert(m.access.features.finance === true && m.access.features.club === true, 'features premium ausentes');
  });

  await step('proprietário não consegue alterar plano/documento diretamente', async () => {
    const res = await ownerA.from('establishments').update({ plan_id: essencial.id }).eq('id', estAId).select('id');
    assert(res.error || (res.data ?? []).length === 0, 'não deveria permitir trocar plan_id');
    const res2 = await ownerA.from('establishments').update({ document: docB }).eq('id', estAId).select('id');
    assert(res2.error || (res2.data ?? []).length === 0, 'não deveria permitir trocar document');
  });

  // ── Onboarding do estabelecimento A ────────────────────────────────────────
  console.log('Onboarding e catálogo');
  await step('página pública fica oculta enquanto não publicada', async () => {
    const { data } = await anon.rpc('get_public_establishment', { p_slug: slugA });
    assert(data === null, 'estabelecimento não publicado não deveria aparecer');
  });

  await step('proprietário atualiza dados, cores e publica', async () => {
    const { error } = await ownerA
      .from('establishments')
      .update({
        description: 'Cabelo, barba e cuidado com você.',
        is_published: true,
        primary_color: '#5B2A4E',
        secondary_color: '#C98B6B',
        background_color: '#FAF7F2',
        address_street: 'Rua das Flores',
        address_number: '100',
        address_neighborhood: 'Centro',
        address_city: 'São Paulo',
        address_state: 'SP',
        address_zip: '01001000',
      })
      .eq('id', estAId);
    assert(!error, error?.message);
  });

  await step('owner cadastra serviços', async () => {
    const r1 = await ownerA
      .from('services')
      .insert({ establishment_id: estAId, name: 'Corte masculino', description: 'Tesoura e máquina', duration_minutes: 30, price_cents: 5000, sort_order: 1 })
      .select('*')
      .single();
    assert(!r1.error, r1.error?.message);
    svc1 = r1.data;
    const r2 = await ownerA
      .from('services')
      .insert({ establishment_id: estAId, name: 'Barba completa', description: 'Toalha quente', duration_minutes: 45, price_cents: 4000, sort_order: 2 })
      .select('*')
      .single();
    assert(!r2.error, r2.error?.message);
    svc2 = r2.data;
  });

  await step('owner cadastra profissionais e habilita serviços', async () => {
    const r1 = await ownerA
      .from('professionals')
      .insert({ establishment_id: estAId, first_name: 'Rafa', last_name: 'Souza', email: emailPro, whatsapp: '11987651111', bio: 'Barbeiro há 8 anos.', color: '#5B2A4E', sort_order: 1 })
      .select('*')
      .single();
    assert(!r1.error, r1.error?.message);
    prof = r1.data;
    const r2 = await ownerA
      .from('professionals')
      .insert({ establishment_id: estAId, first_name: 'Bia', last_name: 'Lima', email: `bia-${tag}@teste.local`, whatsapp: '11987652222', bio: 'Especialista em cortes.', color: '#C98B6B', sort_order: 2 })
      .select('*')
      .single();
    assert(!r2.error, r2.error?.message);
    prof2 = r2.data;

    const ps = await ownerA.from('professional_services').insert([
      { establishment_id: estAId, professional_id: prof.id, service_id: svc1.id },
      { establishment_id: estAId, professional_id: prof.id, service_id: svc2.id },
      { establishment_id: estAId, professional_id: prof2.id, service_id: svc1.id },
    ]);
    assert(!ps.error, ps.error?.message);
  });

  await step('turnos válidos são aceitos; fora do funcionamento e sobrepostos são recusados', async () => {
    const ok = await ownerA.from('professional_shifts').insert([
      { establishment_id: estAId, professional_id: prof.id, weekday: targetWeekday, starts_at: '09:00', ends_at: '12:00' },
      { establishment_id: estAId, professional_id: prof.id, weekday: targetWeekday, starts_at: '13:00', ends_at: '18:00' },
      { establishment_id: estAId, professional_id: prof2.id, weekday: targetWeekday, starts_at: '09:00', ends_at: '12:00' },
    ]);
    assert(!ok.error, ok.error?.message);

    const fora = await ownerA.from('professional_shifts').insert({
      establishment_id: estAId, professional_id: prof2.id, weekday: targetWeekday, starts_at: '08:00', ends_at: '09:30',
    });
    expectError(fora, 'TURNO_FORA_DO_FUNCIONAMENTO');

    const sobreposto = await ownerA.from('professional_shifts').insert({
      establishment_id: estAId, professional_id: prof.id, weekday: targetWeekday, starts_at: '10:00', ends_at: '11:00',
    });
    expectError(sobreposto, 'TURNOS_SOBREPOSTOS');
  });

  await step('funcionamento sobreposto é recusado', async () => {
    const res = await ownerA.from('business_hours').insert({
      establishment_id: estAId, weekday: targetWeekday, opens_at: '11:00', closes_at: '14:00',
    });
    expectError(res, 'HORARIOS_SOBREPOSTOS');
  });

  await step('página pública retorna somente dados públicos do estabelecimento', async () => {
    const { data, error } = await anon.rpc('get_public_establishment', { p_slug: slugA });
    assert(!error, error?.message);
    assert(data && data.id === estAId, 'estabelecimento não retornado');
    assert(data.services.length === 2, 'serviços públicos incorretos');
    assert(data.professionals.length === 2, 'profissionais públicos incorretos');
    assert(data.professionals[0].service_ids.length >= 1, 'serviços do profissional ausentes');
    assert(data.booking_rules.min_notice_minutes === 60, 'regras de agendamento ausentes');
    assert(!('document' in data) && !('owner_id' in data), 'dados sensíveis expostos');
    const s1 = data.services.find((s) => s.id === svc1.id);
    assert(s1.professional_ids.length === 2, 'habilidades não refletidas');
  });

  // ── Disponibilidade ────────────────────────────────────────────────────────
  console.log('Disponibilidade');
  let slots30 = [];
  await step('slots de 30 min respeitam funcionamento, pausa e turnos', async () => {
    const { data, error } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: targetDate,
    });
    assert(!error, error?.message);
    slots30 = data;
    const iso = (t) => localToIso(targetDate, t);
    const starts = startSet(data);
    assert(starts.has(iso('09:00')), '09:00 deveria estar disponível');
    assert(starts.has(iso('11:30')), '11:30 deveria estar disponível (termina 12:00)');
    assert(!starts.has(iso('12:00')), '12:00 está na pausa');
    assert(starts.has(iso('13:00')), '13:00 deveria estar disponível');
    assert(starts.has(iso('17:30')), '17:30 deveria estar disponível');
    assert(!starts.has(iso('18:00')), '18:00 está fora do turno');
    assert(!starts.has(iso('08:30')), '08:30 está fora do turno');
    assert(data.length === 16, `esperava 16 slots (6+10), recebeu ${data.length}`);
  });

  await step('slots de 45 min não começam se ultrapassarem o fim do turno', async () => {
    const { data, error } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc2.id, p_professional_id: prof.id, p_date: targetDate,
    });
    assert(!error, error?.message);
    const starts = startSet(data);
    assert(starts.has(localToIso(targetDate, '11:00')), '11:00 (até 11:45) deveria existir');
    assert(!starts.has(localToIso(targetDate, '11:30')), '11:30 (até 12:15) não poderia existir');
    assert(starts.has(localToIso(targetDate, '17:00')), '17:00 (até 17:45) deveria existir');
    assert(!starts.has(localToIso(targetDate, '17:30')), '17:30 (até 18:15) não poderia existir');
  });

  await step('sem filtro de profissional, retorna slots dos dois profissionais aptos', async () => {
    const { data, error } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: null, p_date: targetDate,
    });
    assert(!error, error?.message);
    const byPro = data.reduce((acc, s) => ((acc[s.professional_id] = (acc[s.professional_id] ?? 0) + 1), acc), {});
    assert(data.some((s) => s.professional_id === prof.id) && data.some((s) => s.professional_id === prof2.id), `faltam profissionais: data=${data.length} byPro=${JSON.stringify(byPro)} prof=${prof.id} prof2=${prof2.id} date=${targetDate} wd=${targetWeekday}`);
  });

  await step('profissional não habilitado não aparece nos slots do serviço', async () => {
    const { data, error } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc2.id, p_professional_id: prof2.id, p_date: targetDate,
    });
    assert(!error, error?.message);
    assert(data.length === 0, 'Bia não faz barba, não deveria ter slots');
  });

  await step('feriado bloqueia o dia inteiro', async () => {
    const holidayDate = addDaysKey(targetDate, 1);
    const ins = await admin.from('holidays').insert({ establishment_id: estAId, date: holidayDate, name: 'Feriado teste' });
    assert(!ins.error, ins.error?.message);
    const { data } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: holidayDate,
    });
    assert((data ?? []).length === 0, 'feriado deveria bloquear os slots');
  });

  await step('bloqueio de agenda remove apenas a janela bloqueada', async () => {
    const b1 = localToIso(targetDate, '09:00');
    const b2 = localToIso(targetDate, '10:00');
    const ins = await ownerA.from('schedule_blocks').insert({
      establishment_id: estAId, professional_id: prof.id, starts_at: b1, ends_at: b2, reason: 'Médico',
    });
    assert(!ins.error, ins.error?.message);
    const { data } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: targetDate,
    });
    const starts = startSet(data);
    assert(!starts.has(localToIso(targetDate, '09:00')) && !starts.has(localToIso(targetDate, '09:30')), 'janela bloqueada ainda disponível');
    assert(starts.has(localToIso(targetDate, '10:00')), '10:00 deveria continuar livre');
    await ownerA.from('schedule_blocks').delete().eq('establishment_id', estAId).eq('reason', 'Médico');
  });

  // ── Agendamento público ────────────────────────────────────────────────────
  console.log('Agendamento público e gestão por token');
  let booking;
  let manageToken;
  const client1Email = `cliente1-${tag}@teste.local`;
  const slot0900 = localToIso(targetDate, '09:00');
  const slot1000 = localToIso(targetDate, '10:00');
  const slot1100 = localToIso(targetDate, '11:00');
  const slot1300 = localToIso(targetDate, '13:00');
  const slot1500 = localToIso(targetDate, '15:00');

  await step('visitante cria agendamento sem cadastro', async () => {
    const { data, error } = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId,
      p_service_id: svc1.id,
      p_professional_id: prof.id,
      p_starts_at: slot0900,
      p_client_name: 'Cliente Um',
      p_birthdate: '1995-05-10',
      p_phone: '11987654321',
      p_email: client1Email,
      p_notes: 'Primeira visita',
    });
    assert(!error, error?.message);
    booking = data;
    manageToken = data.manage_token;
    clientId = data.client_id;
    assert(booking.appointment_id && manageToken && manageToken.length >= 32, 'token/agendamento inválido');
    assert(sameInstant(booking.ends_at, localToIso(targetDate, '09:30')), 'fim deveria ser 09:30');
  });

  await step('mesmo horário não pode ser reservado duas vezes', async () => {
    const res = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot0900,
      p_client_name: 'Cliente Dois', p_birthdate: '1990-01-01', p_phone: '11987654322', p_email: `cliente2-${tag}@teste.local`, p_notes: '',
    });
    expectError(res, 'HORARIO_INDISPONIVEL');
  });

  await step('horário fora da grade de slots é recusado', async () => {
    const res = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id,
      p_starts_at: localToIso(targetDate, '09:15'),
      p_client_name: 'Cliente Fora', p_birthdate: '1990-01-01', p_phone: '11987654323', p_email: `cliente3-${tag}@teste.local`, p_notes: '',
    });
    expectError(res, 'HORARIO_INDISPONIVEL');
  });

  await step('serviço não habilitado para o profissional é recusado', async () => {
    const res = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc2.id, p_professional_id: prof2.id, p_starts_at: slot1000,
      p_client_name: 'Cliente Errado', p_birthdate: '1990-01-01', p_phone: '11987654324', p_email: `cliente4-${tag}@teste.local`, p_notes: '',
    });
    expectError(res, 'PROFISSIONAL_NAO_HABILITADO');
  });

  await step('data de nascimento é obrigatória no agendamento público', async () => {
    const res = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1000,
      p_client_name: 'Sem Nascimento', p_birthdate: null, p_phone: '11987654325', p_email: `cliente5-${tag}@teste.local`, p_notes: '',
    });
    expectError(res, 'DATA_NASCIMENTO_OBRIGATORIA');
  });

  await step('duas reservas simultâneas no mesmo horário: apenas uma vence', async () => {
    const call = (n) =>
      anon.rpc('create_public_booking', {
        p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1100,
        p_client_name: `Corrida ${n}`, p_birthdate: '1992-02-02', p_phone: `1198765440${n}`, p_email: `corrida${n}-${tag}@teste.local`, p_notes: '',
      });
    const [r1, r2] = await Promise.all([call(1), call(2)]);
    const oks = [r1, r2].filter((r) => r.data?.appointment_id);
    const errs = [r1, r2].filter((r) => r.error);
    assert(oks.length === 1 && errs.length === 1, `esperava 1 sucesso e 1 erro; sucessos=${oks.length}, erros=${errs.length}`);
    assert(String(errs[0].error.message).includes('HORARIO_INDISPONIVEL'), `erro inesperado: ${errs[0].error.message}`);
  });

  await step('visitante não consegue inserir agendamento direto na tabela', async () => {
    const res = await anon.from('appointments').insert({
      establishment_id: estAId, professional_id: prof.id, service_id: svc1.id, client_id: clientId,
      service_name: 'Hack', duration_minutes: 30, price_cents: 0,
      starts_at: slot1500, ends_at: localToIso(targetDate, '15:30'),
    });
    assert(res.error, 'insert anônimo deveria falhar');
  });

  await step('consulta por token retorna o agendamento e token inválido não retorna nada', async () => {
    const { data, error } = await anon.rpc('get_booking_by_token', { p_token: manageToken });
    assert(!error && data && data.id === booking.appointment_id, error?.message ?? 'não encontrado');
    assert(data.client_confirmed_at === null && data.status === 'scheduled', 'estado inicial inesperado');
    const bad = await anon.rpc('get_booking_by_token', { p_token: 'invalido' });
    assert(bad.data === null, 'token inválido não deveria retornar dados');
    const raw = await anon.from('appointments').select('id').eq('id', booking.appointment_id);
    assert((raw.data ?? []).length === 0, 'token não pode dar acesso direto à tabela');
  });

  await step('cliente confirma presença pelo token', async () => {
    const { data, error } = await anon.rpc('confirm_booking_by_token', { p_token: manageToken });
    assert(!error && data.client_confirmed_at, error?.message ?? 'não confirmou');
  });

  await step('cliente remarca pelo token para outro horário livre', async () => {
    const { data, error } = await anon.rpc('reschedule_booking_by_token', { p_token: manageToken, p_starts_at: slot1300 });
    assert(!error, error?.message);
    assert(sameInstant(data.starts_at, slot1300) && data.reschedule_count === 1, 'remarcação não aplicada');
    assert(data.client_confirmed_at === null, 'confirmação deveria ser resetada');
    const { data: free } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: targetDate,
    });
    assert(free.some((s) => sameInstant(s.starts_at, slot0900)), 'horário antigo deveria voltar a ficar livre');
  });

  await step('cliente não consegue remarcar para horário ocupado', async () => {
    const res = await anon.rpc('reschedule_booking_by_token', { p_token: manageToken, p_starts_at: slot1100 });
    expectError(res, 'HORARIO_INDISPONIVEL');
  });

  await step('cancelamento fora do prazo é recusado e dentro do prazo libera o horário', async () => {
    const up = await ownerA.from('establishments').update({ cancel_window_minutes: 10080 }).eq('id', estAId);
    assert(!up.error, up.error?.message);
    const blocked = await anon.rpc('cancel_booking_by_token', { p_token: manageToken, p_reason: 'Imprevisto' });
    expectError(blocked, 'FORA_DO_PRAZO_DE_CANCELAMENTO');
    await ownerA.from('establishments').update({ cancel_window_minutes: 120 }).eq('id', estAId);

    const { data, error } = await anon.rpc('cancel_booking_by_token', { p_token: manageToken, p_reason: 'Imprevisto' });
    assert(!error, error?.message);
    assert(data.status === 'canceled' && data.canceled_by === 'client', 'cancelamento não registrado');
    const again = await anon.rpc('cancel_booking_by_token', { p_token: manageToken });
    expectError(again, 'AGENDAMENTO_NAO_CANCELAVEL');

    const { data: free } = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: targetDate,
    });
    assert(free.some((s) => sameInstant(s.starts_at, slot1300)), 'horário cancelado deveria ficar livre');
  });

  // ── Isolamento entre tenants (RLS) ─────────────────────────────────────────
  console.log('Isolamento entre estabelecimentos (RLS)');
  await step('B não lê serviços, profissionais, clientes, agendamentos nem assinatura de A', async () => {
    const checks = [
      ['services', ownerB.from('services').select('id').eq('establishment_id', estAId)],
      ['professionals', ownerB.from('professionals').select('id').eq('establishment_id', estAId)],
      ['clients', ownerB.from('clients').select('id').eq('establishment_id', estAId)],
      ['appointments', ownerB.from('appointments').select('id').eq('establishment_id', estAId)],
      ['subscriptions', ownerB.from('subscriptions').select('id').eq('establishment_id', estAId)],
      ['billing_invoices', ownerB.from('billing_invoices').select('id').eq('establishment_id', estAId)],
      ['establishments', ownerB.from('establishments').select('id').eq('id', estAId)],
      ['business_hours', ownerB.from('business_hours').select('id').eq('establishment_id', estAId)],
      ['payment_methods', ownerB.from('payment_methods').select('id').eq('establishment_id', estAId)],
    ];
    for (const [name, p] of checks) {
      const { data, error } = await p;
      assert(!error, `${name}: ${error?.message}`);
      assert((data ?? []).length === 0, `B viu ${data.length} registro(s) de ${name} de A`);
    }
  });

  await step('B não altera nem exclui dados de A', async () => {
    const u1 = await ownerB.from('establishments').update({ name: 'Invadido' }).eq('id', estAId).select('id');
    assert((u1.data ?? []).length === 0, 'B alterou estabelecimento de A');
    const u2 = await ownerB.from('services').update({ price_cents: 1 }).eq('id', svc1.id).select('id');
    assert((u2.data ?? []).length === 0, 'B alterou serviço de A');
    const u3 = await ownerB.from('services').delete().eq('id', svc1.id).select('id');
    assert((u3.data ?? []).length === 0, 'B excluiu serviço de A');
    const u4 = await ownerB.from('appointments').update({ status: 'canceled' }).eq('id', booking.appointment_id).select('id');
    assert(u4.error || (u4.data ?? []).length === 0, 'B alterou agendamento de A');
    const { data: after } = await admin.from('services').select('price_cents').eq('id', svc1.id).single();
    assert(after.price_cents === 5000, 'preço do serviço de A foi alterado');
  });

  await step('B não insere registros usando o establishment_id de A', async () => {
    const res = await ownerB.from('services').insert({ establishment_id: estAId, name: 'Invasor', duration_minutes: 30, price_cents: 100 });
    assert(res.error, 'insert cross-tenant deveria falhar');
    const r2 = await ownerB.from('clients').insert({ establishment_id: estAId, name: 'Invasor', phone: '11999999999' });
    assert(r2.error, 'insert de cliente cross-tenant deveria falhar');
  });

  await step('recurso Premium é bloqueado para o plano Essencial (clube/financeiro/estoque/CRM)', async () => {
    const club = await ownerB.from('club_plans').insert({ establishment_id: estBId, name: 'Clube', price_cents: 5000, benefit_type: 'unlimited' });
    assert(club.error, 'Essencial não deveria criar plano de clube');
    const fin = await ownerB.from('finance_entries').insert({ establishment_id: estBId, type: 'expense', description: 'Teste', amount_cents: 100 });
    assert(fin.error, 'Essencial não deveria lançar despesa');
    const prod = await ownerB.from('inventory_products').insert({ establishment_id: estBId, name: 'Pomada' });
    assert(prod.error, 'Essencial não deveria criar produto');
    const camp = await ownerB.from('crm_campaigns').insert({ establishment_id: estBId, name: 'X', subject: 'X', body: 'X', segment: 'all' });
    assert(camp.error, 'Essencial não deveria criar campanha');
    const read = await ownerB.from('finance_entries').select('id').eq('establishment_id', estBId);
    assert(!read.error && read.data.length === 0, 'Essencial não deveria ler financeiro');
  });

  await step('B não consegue se auto-promover a platform_admin', async () => {
    const res = await ownerB.from('platform_admins').insert({ user_id: ownerBUser.id });
    assert(res.error, 'insert em platform_admins deveria falhar');
  });

  // ── Modo profissional ──────────────────────────────────────────────────────
  console.log('Modo profissional');
  let proEmail = emailPro;
  let proClient;
  let apptProf2;
  let apptPro;
  await step('convite vinculado: profissional acessa apenas a própria agenda', async () => {
    const proUser = await createAuthUser(proEmail, 'Rafa Souza');
    const { error: e1 } = await admin.from('professionals').update({ user_id: proUser.id }).eq('id', prof.id);
    assert(!e1, e1?.message);
    const { error: e2 } = await admin.from('establishment_members').insert({
      establishment_id: estAId, user_id: proUser.id, role: 'professional', professional_id: prof.id,
    });
    assert(!e2, e2?.message);
    proClient = (await userClient(proEmail, password)).client;

    const { data: ctx } = await proClient.rpc('get_my_context');
    const m = ctx.memberships.find((x) => x.establishment_id === estAId);
    assert(m && m.role === 'professional' && m.professional_id === prof.id, 'membership do profissional incorreta');

    // Agendamento da Bia (prof2) feito pelo painel do proprietário
    const r = await ownerA.rpc('create_panel_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof2.id, p_starts_at: slot1000,
      p_client_name: 'Cliente da Bia', p_phone: '11987655555', p_email: null, p_birthdate: null, p_notes: '', p_client_id: null,
    });
    assert(!r.error, r.error?.message);
    apptProf2 = r.data;

    // Agendamento do Rafa feito pelo próprio profissional
    const own = await proClient.rpc('create_panel_booking', {
      p_establishment_id: estAId, p_service_id: svc2.id, p_professional_id: prof.id, p_starts_at: slot1000,
      p_client_name: 'Cliente do Rafa', p_phone: '11987656666', p_email: null, p_birthdate: null, p_notes: '', p_client_id: null,
    });
    assert(!own.error, own.error?.message);
    apptPro = own.data;

    const { data: visible } = await proClient.from('appointments').select('id,professional_id').eq('establishment_id', estAId);
    assert(visible.length >= 1 && visible.every((a) => a.professional_id === prof.id), `profissional viu agendamentos de terceiros: ${JSON.stringify(visible)}`);
    assert(!visible.some((a) => a.id === apptProf2.appointment_id), 'profissional não deveria ver o agendamento da Bia');

    const forbiddenCreate = await proClient.rpc('create_panel_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof2.id, p_starts_at: slot1300,
      p_client_name: 'Tentativa', p_phone: '11987657777', p_email: null, p_birthdate: null, p_notes: '', p_client_id: null,
    });
    expectError(forbiddenCreate, 'SEM_PERMISSAO');

    const forbiddenStatus = await proClient.rpc('update_appointment_status', { p_appointment_id: apptProf2.appointment_id, p_status: 'canceled' });
    expectError(forbiddenStatus, 'SEM_PERMISSAO');

    const forbiddenReschedule = await proClient.rpc('reschedule_appointment_panel', { p_appointment_id: apptProf2.appointment_id, p_starts_at: slot1500 });
    expectError(forbiddenReschedule, 'SEM_PERMISSAO');

    const forbiddenCancel = await proClient.rpc('update_appointment_status', { p_appointment_id: apptProf2.appointment_id, p_status: 'canceled' });
    expectError(forbiddenCancel, 'SEM_PERMISSAO');
  });

  await step('profissional edita o próprio perfil via RPC, mas não dados de terceiros', async () => {
    const { error } = await proClient.rpc('update_professional_self', {
      p_professional_id: prof.id, p_first_name: 'Rafael', p_last_name: 'Souza', p_whatsapp: '11987651111',
      p_bio: 'Barbeiro há 9 anos, especialista em degradê.', p_photo_url: null,
    });
    assert(!error, error?.message);
    const { data } = await admin.from('professionals').select('first_name,bio,email').eq('id', prof.id).single();
    assert(data.first_name === 'Rafael' && data.bio.includes('degradê'), 'perfil não atualizado');
    assert(data.email === emailPro, 'e-mail não deveria mudar');

    const other = await proClient.rpc('update_professional_self', {
      p_professional_id: prof2.id, p_first_name: 'Hack', p_last_name: '', p_whatsapp: '', p_bio: '', p_photo_url: null,
    });
    expectError(other, 'SEM_PERMISSAO');

    const direct = await proClient.from('professionals').update({ bio: 'direto' }).eq('id', prof.id).select('id');
    assert(direct.error || (direct.data ?? []).length === 0, 'profissional não pode alterar a tabela direto');
  });

  await step('profissional conclui o próprio atendimento e gera receita uma única vez', async () => {
    const before = await admin.from('finance_entries').select('id').eq('appointment_id', apptPro.appointment_id);
    assert((before.data ?? []).length === 0, 'serviço agendado não pode gerar receita antes de concluir');
    const { data, error } = await proClient.rpc('update_appointment_status', { p_appointment_id: apptPro.appointment_id, p_status: 'completed' });
    assert(!error && data.status === 'completed', error?.message);
    const after = await admin.from('finance_entries').select('*').eq('appointment_id', apptPro.appointment_id);
    assert(after.data.length === 1, 'receita não lançada ao concluir');
    assert(after.data[0].amount_cents === 4000 && after.data[0].origin === 'service', 'valor/origem da receita incorretos');
    const again = await proClient.rpc('update_appointment_status', { p_appointment_id: apptPro.appointment_id, p_status: 'completed' });
    assert(!again.error, again.error?.message);
    const count = await admin.from('finance_entries').select('id').eq('appointment_id', apptPro.appointment_id);
    assert(count.data.length === 1, 'receita duplicada');
    const cancel = await proClient.rpc('update_appointment_status', { p_appointment_id: apptPro.appointment_id, p_status: 'canceled' });
    expectError(cancel, 'TRANSICAO_INVALIDA');
    const direct = await proClient.from('appointments').update({ price_cents: 1 }).eq('id', apptPro.appointment_id).select('id');
    assert(direct.error || (direct.data ?? []).length === 0, 'agendamento não pode ser editado direto');
  });

  await step('profissional não acessa financeiro, estoque, clube nem CRM do estabelecimento', async () => {
    for (const table of ['finance_entries', 'inventory_products', 'club_plans', 'crm_campaigns', 'billing_invoices']) {
      const { data, error } = await proClient.from(table).select('id').eq('establishment_id', estAId).limit(1);
      assert(!error || (data ?? []).length === 0, `${table} deveria estar oculto`);
      assert((data ?? []).length === 0, `profissional viu ${table}`);
    }
  });

  // ── Clube de assinaturas ───────────────────────────────────────────────────
  console.log('Clube de assinaturas');
  let unlimitedPlan;
  let creditsPlan;
  let clubUnlimitedSubId;
  await step('proprietário Premium cria planos de clube', async () => {
    const r1 = await ownerA.from('club_plans').insert({
      establishment_id: estAId, name: 'Clube Ilimitado', description: 'Corte e barba sem limite', price_cents: 14990,
      cycle_months: 1, benefit_type: 'unlimited', credits_per_cycle: null, sort_order: 1,
    }).select('*').single();
    assert(!r1.error, r1.error?.message);
    unlimitedPlan = r1.data;
    const r2 = await ownerA.from('club_plans').insert({
      establishment_id: estAId, name: 'Clube 2 Cortes', description: 'Dois cortes por mês', price_cents: 8900,
      cycle_months: 1, benefit_type: 'credits', credits_per_cycle: 2, sort_order: 2,
    }).select('*').single();
    assert(!r2.error, r2.error?.message);
    creditsPlan = r2.data;
  });

  await step('cliente do plano ilimitado agenda sem pagar serviço e não gera receita de serviço', async () => {
    const today = spDateKey();
    const r = await ownerA.from('client_club_subscriptions').insert({
      establishment_id: estAId, club_plan_id: unlimitedPlan.id, client_id: clientId, status: 'active',
      started_at: today, current_period_start: today, current_period_end: addDaysKey(today, 30), credits_remaining: null, price_cents: 14990,
    }).select('*').single();
    assert(!r.error, r.error?.message);
    clubUnlimitedSubId = r.data.id;

    const bk = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1300,
      p_client_name: 'Cliente Um', p_birthdate: '1995-05-10', p_phone: '11987654321', p_email: client1Email, p_notes: '',
    });
    assert(!bk.error, bk.error?.message);
    assert(bk.data.covered_by_club === true, 'agendamento deveria ser coberto pelo clube');
    const done = await ownerA.rpc('update_appointment_status', { p_appointment_id: bk.data.appointment_id, p_status: 'completed' });
    assert(!done.error, done.error?.message);
    const fin = await admin.from('finance_entries').select('id').eq('appointment_id', bk.data.appointment_id);
    assert(fin.data.length === 0, 'atendimento do clube não deveria gerar receita de serviço');
  });

  await step('plano de créditos desconta ao agendar, devolve ao cancelar e cobre ao concluir', async () => {
    const today = spDateKey();
    const r1 = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1500,
      p_client_name: 'Cliente Créditos', p_birthdate: '1993-03-03', p_phone: '11987659999', p_email: `creditos-${tag}@teste.local`, p_notes: '',
    });
    assert(!r1.error, r1.error?.message);
    clientCreditsId = r1.data.client_id;
    // O primeiro agendamento foi criado antes da assinatura: não deve estar coberto.
    assert(r1.data.covered_by_club === false, 'sem assinatura ativa não deveria cobrir');
    await ownerA.rpc('update_appointment_status', { p_appointment_id: r1.data.appointment_id, p_status: 'canceled' });

    const sub = await ownerA.from('client_club_subscriptions').insert({
      establishment_id: estAId, club_plan_id: creditsPlan.id, client_id: clientCreditsId, status: 'active',
      started_at: today, current_period_start: today, current_period_end: addDaysKey(today, 30), credits_remaining: 2, price_cents: 8900,
    }).select('*').single();
    assert(!sub.error, sub.error?.message);

    const r2 = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1500,
      p_client_name: 'Cliente Créditos', p_birthdate: '1993-03-03', p_phone: '11987659999', p_email: `creditos-${tag}@teste.local`, p_notes: '',
    });
    assert(!r2.error && r2.data.covered_by_club === true, r2.error?.message ?? 'deveria cobrir com créditos');
    const afterBook = await admin.from('client_club_subscriptions').select('credits_remaining').eq('id', sub.data.id).single();
    assert(afterBook.data.credits_remaining === 1, `créditos após agendar: ${afterBook.data.credits_remaining}`);

    const cancel = await anon.rpc('cancel_booking_by_token', { p_token: r2.data.manage_token });
    assert(!cancel.error, cancel.error?.message);
    const afterCancel = await admin.from('client_club_subscriptions').select('credits_remaining').eq('id', sub.data.id).single();
    assert(afterCancel.data.credits_remaining === 2, `crédito não devolvido: ${afterCancel.data.credits_remaining}`);

    const r3 = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1500,
      p_client_name: 'Cliente Créditos', p_birthdate: '1993-03-03', p_phone: '11987659999', p_email: `creditos-${tag}@teste.local`, p_notes: '',
    });
    assert(!r3.error, r3.error?.message);
    const done = await ownerA.rpc('update_appointment_status', { p_appointment_id: r3.data.appointment_id, p_status: 'completed' });
    assert(!done.error, done.error?.message);
    const afterDone = await admin.from('client_club_subscriptions').select('credits_remaining').eq('id', sub.data.id).single();
    assert(afterDone.data.credits_remaining === 1, 'crédito deveria permanecer consumido após concluir');
    const fin = await admin.from('finance_entries').select('id').eq('appointment_id', r3.data.appointment_id);
    assert(fin.data.length === 0, 'coberto pelo clube não gera receita de serviço');
  });

  // ── Estoque ────────────────────────────────────────────────────────────────
  console.log('Estoque');
  await step('movimentações atualizam o saldo e impedem estoque negativo', async () => {
    const p = await ownerA.from('inventory_products').insert({
      establishment_id: estAId, name: 'Pomada modeladora', category: 'Finalizadores', sku: 'POM-01', unit: 'un',
      cost_cents: 1800, sale_price_cents: 3500, stock_quantity: 5, min_stock: 2,
    }).select('*').single();
    assert(!p.error, p.error?.message);
    const out2 = await ownerA.from('inventory_movements').insert({
      establishment_id: estAId, product_id: p.data.id, type: 'out', quantity: 2, reason: 'Uso interno',
    });
    assert(!out2.error, out2.error?.message);
    const s1 = await admin.from('inventory_products').select('stock_quantity').eq('id', p.data.id).single();
    assert(Number(s1.data.stock_quantity) === 3, `saldo esperado 3, obtido ${s1.data.stock_quantity}`);

    const out10 = await ownerA.from('inventory_movements').insert({
      establishment_id: estAId, product_id: p.data.id, type: 'out', quantity: 10, reason: 'Exagerado',
    });
    expectError(out10, 'ESTOQUE_INSUFICIENTE');
    const s2 = await admin.from('inventory_products').select('stock_quantity').eq('id', p.data.id).single();
    assert(Number(s2.data.stock_quantity) === 3, 'saldo mudou após movimentação recusada');

    const adj = await ownerA.from('inventory_movements').insert({
      establishment_id: estAId, product_id: p.data.id, type: 'adjustment', quantity: -1, reason: 'Inventário',
    });
    assert(!adj.error, adj.error?.message);
    const s3 = await admin.from('inventory_products').select('stock_quantity').eq('id', p.data.id).single();
    assert(Number(s3.data.stock_quantity) === 2, `saldo esperado 2, obtido ${s3.data.stock_quantity}`);
  });

  // ── Cobrança, tolerância de 2 dias e bloqueio ─────────────────────────────
  console.log('Assinatura, tolerância e bloqueio');
  await step('pagamento de fatura ativa a assinatura e é idempotente', async () => {
    const inv = await admin.from('billing_invoices').insert({
      establishment_id: estAId, subscription_id: estA.subscription_id, plan_id: premium.id,
      description: 'Assinatura Premium', amount_cents: 8990, status: 'pending', due_date: spDateKey(),
    }).select('*').single();
    assert(!inv.error, inv.error?.message);
    const pay = await admin.rpc('apply_invoice_payment', { p_invoice_id: inv.data.id });
    assert(!pay.error && pay.data.already_paid === false, pay.error?.message);
    const idem = await admin.rpc('apply_invoice_payment', { p_invoice_id: inv.data.id });
    assert(!idem.error && idem.data.already_paid === true, 'segundo processamento deveria ser idempotente');
    const sub = await admin.from('subscriptions').select('status,current_period_end').eq('id', estA.subscription_id).single();
    assert(sub.data.status === 'active', `status: ${sub.data.status}`);
    assert(sameInstant(sub.data.current_period_end, pay.data.period_end), 'fim do período diverge do pagamento');
    assert(idem.data.already_paid === true, 'reprocessamento deveria ser idempotente');
    const access = await admin.rpc('establishment_access_state', { p_establishment_id: estAId });
    assert(access.data.phase === 'active' && access.data.allowed === true, 'acesso deveria estar ativo');
  });

  await step('durante os 2 dias de tolerância o acesso continua liberado', async () => {
    await admin.from('subscriptions').update({
      trial_ends_at: null,
      current_period_end: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
    }).eq('establishment_id', estAId);
    const { data: ctx } = await ownerA.rpc('get_my_context');
    const m = ctx.memberships.find((x) => x.establishment_id === estAId);
    assert(m.access.phase === 'grace' && m.access.allowed === true, `fase ${m.access.phase}, allowed ${m.access.allowed}`);
    const refresh = await admin.rpc('refresh_subscription_status', { p_establishment_id: estAId });
    assert(refresh.data === 'overdue', `status esperado overdue, obtido ${refresh.data}`);
    const pub = await anon.rpc('get_public_establishment', { p_slug: slugA });
    assert(pub.data && pub.data.id === estAId, 'página pública deveria continuar no ar na tolerância');
    const slots = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: targetDate,
    });
    assert((slots.data ?? []).length > 0, 'agenda deveria continuar funcionando na tolerância');
  });

  await step('após 2 dias sem pagamento o acesso é bloqueado, preservando os dados', async () => {
    await admin.from('subscriptions').update({
      current_period_end: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
    }).eq('establishment_id', estAId);
    const refresh = await admin.rpc('refresh_subscription_status', { p_establishment_id: estAId });
    assert(refresh.data === 'blocked', `status esperado blocked, obtido ${refresh.data}`);
    const { data: ctx } = await ownerA.rpc('get_my_context');
    const m = ctx.memberships.find((x) => x.establishment_id === estAId);
    assert(m.access.phase === 'blocked' && m.access.allowed === false, 'acesso deveria estar bloqueado');

    // 1) dados preservados
    const services = await admin.from('services').select('id').eq('establishment_id', estAId);
    assert(services.data.length === 2, 'serviços deveriam ser preservados');
    const appts = await admin.from('appointments').select('id').eq('establishment_id', estAId);
    assert(appts.data.length >= 3, 'agendamentos deveriam ser preservados');
    const ownerRead = await ownerA.from('appointments').select('id').eq('establishment_id', estAId);
    assert(!ownerRead.error && ownerRead.data.length >= 3, 'proprietário deveria continuar consultando o histórico');

    // 2) escritas operacionais bloqueadas
    const ins = await ownerA.from('services').insert({ establishment_id: estAId, name: 'Bloqueado', duration_minutes: 30, price_cents: 1000 });
    assert(ins.error, 'cadastro de serviço deveria ser bloqueado');
    const upd = await ownerA.from('services').update({ price_cents: 1234 }).eq('id', svc1.id).select('id');
    assert(upd.error || (upd.data ?? []).length === 0, 'edição de serviço deveria ser bloqueada');
    const panel = await ownerA.rpc('create_panel_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1000,
      p_client_name: 'Bloqueado', p_phone: '11987650000', p_email: null, p_birthdate: null, p_notes: '', p_client_id: null,
    });
    expectError(panel, 'ACESSO_BLOQUEADO');

    // 3) página pública e novos agendamentos fora do ar
    const pub = await anon.rpc('get_public_establishment', { p_slug: slugA });
    assert(pub.data === null, 'página pública deveria sair do ar');
    const slots = await anon.rpc('get_available_slots', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_date: targetDate,
    });
    assert((slots.data ?? []).length === 0, 'não deveria oferecer horários bloqueado');
    const bk = await anon.rpc('create_public_booking', {
      p_establishment_id: estAId, p_service_id: svc1.id, p_professional_id: prof.id, p_starts_at: slot1000,
      p_client_name: 'Bloqueado', p_birthdate: '1990-01-01', p_phone: '11987650000', p_email: null, p_notes: '',
    });
    expectError(bk, 'ESTABELECIMENTO_INDISPONIVEL');

    // 4) cancelamento de agendamento existente continua permitido (protege o cliente)
    const cancel = await ownerA.rpc('update_appointment_status', { p_appointment_id: apptProf2.appointment_id, p_status: 'canceled' });
    assert(!cancel.error, cancel.error?.message);

    // 5) proprietário ainda consegue atualizar dados cadastrais (ex.: página de assinatura)
    const updEst = await ownerA.from('establishments').update({ description: 'Aguardando regularização' }).eq('id', estAId).select('id');
    assert(!updEst.error && updEst.data.length === 1, 'estabelecimento deveria continuar editável para regularização');
  });

  await step('pagamento da fatura desbloqueia o acesso novamente', async () => {
    const inv = await admin.from('billing_invoices').insert({
      establishment_id: estAId, subscription_id: estA.subscription_id, plan_id: premium.id,
      description: 'Assinatura Premium (regularização)', amount_cents: 8990, status: 'pending', due_date: spDateKey(),
    }).select('*').single();
    assert(!inv.error, inv.error?.message);
    const pay = await admin.rpc('apply_invoice_payment', { p_invoice_id: inv.data.id });
    assert(!pay.error, pay.error?.message);
    await admin.rpc('refresh_subscription_status', { p_establishment_id: estAId });
    const { data: ctx } = await ownerA.rpc('get_my_context');
    const m = ctx.memberships.find((x) => x.establishment_id === estAId);
    assert(m.access.phase === 'active' && m.access.allowed === true, 'deveria reativar após pagamento');
    const pub = await anon.rpc('get_public_establishment', { p_slug: slugA });
    assert(pub.data && pub.data.id === estAId, 'página pública deveria voltar');
  });

  await step('teste gratuito é concedido uma única vez por CPF/CNPJ', async () => {
    const e1 = `trial1-${tag}@teste.local`;
    const u1 = await createAuthUser(e1, 'Trial Um');
    const r1 = await admin.rpc('create_establishment_for_owner', {
      p_user_id: u1.id, p_name: `Trial Um ${tag}`, p_document: docD, p_document_type: 'cnpj',
      p_email: e1, p_phone: '11987650010', p_instagram: null, p_plan_slug: 'premium', p_slug: null,
    });
    assert(!r1.error && r1.data.trial_granted === true, r1.error?.message ?? 'primeiro trial deveria ser concedido');
    const del = await admin.from('establishments').delete().eq('id', r1.data.establishment_id);
    assert(!del.error, del.error?.message);

    const e2 = `trial2-${tag}@teste.local`;
    const u2 = await createAuthUser(e2, 'Trial Dois');
    const r2 = await admin.rpc('create_establishment_for_owner', {
      p_user_id: u2.id, p_name: `Trial Dois ${tag}`, p_document: docD, p_document_type: 'cnpj',
      p_email: e2, p_phone: '11987650011', p_instagram: null, p_plan_slug: 'premium', p_slug: null,
    });
    assert(!r2.error, r2.error?.message);
    assert(r2.data.trial_granted === false, 'segundo cadastro com mesmo CNPJ não pode ganhar novo teste');
    const state = await admin.rpc('establishment_access_state', { p_establishment_id: r2.data.establishment_id });
    assert(state.data.allowed === true && state.data.phase !== 'trialing', `fase inesperada: ${state.data.phase}`);
    assert(state.data.grace_until && new Date(state.data.grace_until) <= new Date(Date.now() + 2.1 * 86400000), 'tolerância deveria ser de 2 dias');
  });

  await step('administrador da plataforma enxerga estabelecimentos, mas só com vínculo explícito', async () => {
    const ins = await admin.from('platform_admins').insert({ user_id: ownerBUser.id });
    assert(!ins.error, ins.error?.message);
    const { data: ctx } = await ownerB.rpc('get_my_context');
    assert(ctx.platform_admin === true, 'deveria ser platform_admin');
    const { data: ests } = await ownerB.from('establishments').select('id').in('id', [estAId, estBId]);
    assert(ests.length === 2, `admin deveria ver os dois estabelecimentos, viu ${ests.length}`);
    const { data: plansData } = await ownerB.from('plans').update({ price_cents: premium.price_cents }).eq('id', premium.id).select('id');
    assert((plansData ?? []).length === 1, 'admin deveria conseguir editar plano');
    const del = await admin.from('platform_admins').delete().eq('user_id', ownerBUser.id);
    assert(!del.error, del.error?.message);
  });

  // ── Resumo ─────────────────────────────────────────────────────────────────
  const failed = results.filter((r) => !r.ok);
  console.log(`\nResultado: ${results.length - failed.length}/${results.length} verificações passaram.`);
  if (failed.length > 0) {
    console.error('\nFalhas:');
    for (const f of failed) console.error(` - ${f.name}: ${f.error}`);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('\nErro fatal no teste:', e);
  process.exit(1);
});
