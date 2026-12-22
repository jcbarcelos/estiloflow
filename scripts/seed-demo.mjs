// Seed de demonstração do EstiloFlow (somente ambiente local/desenvolvimento).
//
// Cria usuários, dois estabelecimentos e dados realistas para testar o sistema:
//   admin@estiloflow.local  — administrador da plataforma (/admin)
//   demo@estiloflow.local   — proprietária do "Studio Marina Duarte" (Premium, publicado)
//   pro@estiloflow.local    — profissional Rafael Souza (modo profissional)
//   solo@estiloflow.local   — proprietária do "Espaço Sol" (Essencial, rascunho)
// Senha de todos: Demo123!
//
// Uso: npm run seed:demo            (exige Supabase local rodando e .env.local)
//      node scripts/seed-demo.mjs --force   (permite rodar contra host remoto)
import sharp from 'sharp';
import {
  adminClient,
  assertEnv,
  makeCpf,
  makeCnpj,
  spDateKey,
  addDaysKey,
  weekdayOfKey,
  localToIso,
} from './lib.mjs';

assertEnv();

const SUPABASE_HOST = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname;
if (!['127.0.0.1', 'localhost'].includes(SUPABASE_HOST) && !process.argv.includes('--force')) {
  console.error(
    `Seed de demonstração bloqueado: o Supabase configurado não é local (${SUPABASE_HOST}).\n` +
      'Use --force apenas se tiver certeza absoluta de que deseja gravar dados de demonstração nesse ambiente.',
  );
  process.exit(1);
}

const admin = adminClient();
const TZ = 'America/Sao_Paulo';
const PASSWORD = 'Demo123!';
const DEMO_EMAILS = [
  'admin@estiloflow.local',
  'demo@estiloflow.local',
  'pro@estiloflow.local',
  'solo@estiloflow.local',
];

const TODAY = spDateKey();
const CURRENT_MONTH = Number(TODAY.slice(5, 7));
const CURRENT_DAY = Number(TODAY.slice(8, 10));

function fail(label, error) {
  if (error) throw new Error(`${label}: ${error.message ?? JSON.stringify(error)}`);
}

function log(msg) {
  console.log(`  ${msg}`);
}

// ── Datas ────────────────────────────────────────────────────────────────────
function shiftMonthsKey(dateKey, delta, day) {
  const [y, m] = dateKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  if (day === undefined) return `${yy}-${mm}`;
  const last = new Date(Date.UTC(yy, d.getUTCMonth() + 1, 0)).getUTCDate();
  return `${yy}-${mm}-${String(Math.min(day, last)).padStart(2, '0')}`;
}

// ── Usuários ─────────────────────────────────────────────────────────────────
async function findAuthUserByEmail(email) {
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    fail('listar usuários', error);
    const found = (data?.users ?? []).find((u) => (u.email ?? '').toLowerCase() === email.toLowerCase());
    if (found) return found;
    if ((data?.users ?? []).length < 200) return null;
    page += 1;
  }
}

async function removeDemoUser(email) {
  const user = await findAuthUserByEmail(email);
  if (!user) return;
  // Estabelecimentos de que é proprietário (cascata em todo o tenant).
  const { data: ests } = await admin.from('establishments').select('id').eq('owner_id', user.id);
  for (const est of ests ?? []) {
    fail('remover estabelecimento antigo', (await admin.from('establishments').delete().eq('id', est.id)).error);
  }
  // Vínculos e cadastros de profissional remanescentes.
  fail('remover vínculos antigos', (await admin.from('establishment_members').delete().eq('user_id', user.id)).error);
  const { data: profs } = await admin.from('professionals').select('id').eq('user_id', user.id);
  for (const prof of profs ?? []) {
    const { error } = await admin.from('professionals').delete().eq('id', prof.id);
    if (error) log(`aviso: não foi possível remover profissional antigo (${error.message})`);
  }
  fail('remover admin antigo', (await admin.from('platform_admins').delete().eq('user_id', user.id)).error);
  fail('remover perfil antigo', (await admin.from('profiles').delete().eq('id', user.id)).error);
  fail('remover usuário antigo', (await admin.auth.admin.deleteUser(user.id)).error);
}

async function createUser(email, fullName) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  fail(`criar usuário ${email}`, error);
  const user = data.user;
  await admin.from('profiles').update({ full_name: fullName }).eq('id', user.id);
  return user;
}

// ── Imagens de marca (geradas com sharp e enviadas ao bucket público) ───────
async function makeLogoBuffer() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="116" fill="#5B2A4E"/>
    <circle cx="256" cy="256" r="196" fill="none" stroke="#C98B6B" stroke-width="10"/>
    <circle cx="256" cy="256" r="172" fill="none" stroke="#FAF7F2" stroke-opacity="0.28" stroke-width="2"/>
    <text x="256" y="322" text-anchor="middle" font-family="Georgia, 'DejaVu Serif', serif" font-size="188" font-weight="700" fill="#FAF7F2" letter-spacing="4">MD</text>
    <rect x="196" y="372" width="120" height="4" rx="2" fill="#C98B6B"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function makeCoverBuffer() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="560" viewBox="0 0 1600 560">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#3B1B33"/>
        <stop offset="0.55" stop-color="#5B2A4E"/>
        <stop offset="1" stop-color="#1B1A1F"/>
      </linearGradient>
      <linearGradient id="copper" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#E3B295"/>
        <stop offset="1" stop-color="#C98B6B"/>
      </linearGradient>
    </defs>
    <rect width="1600" height="560" fill="url(#bg)"/>
    <circle cx="1330" cy="120" r="330" fill="#C98B6B" fill-opacity="0.12"/>
    <circle cx="1330" cy="120" r="230" fill="none" stroke="#C98B6B" stroke-opacity="0.35" stroke-width="2"/>
    <circle cx="1460" cy="440" r="180" fill="#5B2A4E" fill-opacity="0.55"/>
    <g transform="translate(1210 150) rotate(18)">
      <rect x="0" y="0" width="70" height="330" rx="35" fill="#FAF7F2" fill-opacity="0.08" stroke="#C98B6B" stroke-opacity="0.5" stroke-width="2"/>
      <path d="M 0 60 L 70 20 L 70 80 L 0 120 Z" fill="#C98B6B" fill-opacity="0.45"/>
      <path d="M 0 150 L 70 110 L 70 170 L 0 210 Z" fill="#FAF7F2" fill-opacity="0.22"/>
      <path d="M 0 240 L 70 200 L 70 260 L 0 300 Z" fill="#C98B6B" fill-opacity="0.45"/>
    </g>
    <text x="110" y="170" font-family="'DejaVu Sans', Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="8" fill="#C98B6B">BARBEARIA E BELEZA</text>
    <text x="106" y="300" font-family="Georgia, 'DejaVu Serif', serif" font-size="104" font-weight="700" fill="#FAF7F2">Studio Marina Duarte</text>
    <rect x="110" y="340" width="92" height="5" rx="2.5" fill="#C98B6B"/>
    <text x="110" y="408" font-family="'DejaVu Sans', Arial, sans-serif" font-size="32" fill="#FAF7F2" fill-opacity="0.78">Cortes, barba, coloração e cuidados — Pinheiros, São Paulo</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function makeAvatarBuffer(initials, background) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="${background}"/>
    <circle cx="200" cy="152" r="66" fill="#FAF7F2" fill-opacity="0.92"/>
    <path d="M 76 400 C 76 300 130 248 200 248 C 270 248 324 300 324 400 Z" fill="#FAF7F2" fill-opacity="0.92"/>
    <text x="200" y="176" text-anchor="middle" font-family="'DejaVu Sans', Arial, sans-serif" font-size="62" font-weight="700" fill="${background}">${initials}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function uploadBranding(path, buffer) {
  const { error } = await admin.storage.from('branding').upload(path, buffer, {
    contentType: 'image/png',
    upsert: true,
    cacheControl: '3600',
  });
  fail(`upload ${path}`, error);
  return admin.storage.from('branding').getPublicUrl(path).data.publicUrl;
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log(`\nEstiloFlow — seed de demonstração (${TODAY})\n`);

  console.log('Limpando dados de demonstração anteriores…');
  for (const email of DEMO_EMAILS) await removeDemoUser(email);
  // Libera o teste gratuito para os documentos de demonstração.
  fail('limpar trial_grants', (await admin.from('trial_grants').delete().is('first_establishment_id', null)).error);

  console.log('Criando usuários…');
  const adminUser = await createUser('admin@estiloflow.local', 'Administrador EstiloFlow');
  const owner = await createUser('demo@estiloflow.local', 'Marina Duarte');
  const proUser = await createUser('pro@estiloflow.local', 'Rafael Souza');
  const solo = await createUser('solo@estiloflow.local', 'Juliana Prado');
  fail('promover admin', (await admin.from('platform_admins').insert({ user_id: adminUser.id })).error);

  // ── Estabelecimento demo (Premium, publicado) ──────────────────────────────
  console.log('Criando Studio Marina Duarte (Premium)…');
  const demoDoc = makeCnpj(2026122201);
  const { data: created, error: createErr } = await admin.rpc('create_establishment_for_owner', {
    p_user_id: owner.id,
    p_name: 'Studio Marina Duarte',
    p_document: demoDoc,
    p_document_type: 'cnpj',
    p_email: 'demo@estiloflow.local',
    p_phone: '11987654321',
    p_instagram: '@studiomarinaduarte',
    p_plan_slug: 'premium',
    p_slug: 'studio-marina-duarte',
  });
  fail('criar estabelecimento demo', createErr);
  const estId = created.establishment_id;

  const [logoBuf, coverBuf, avatarRafael, avatarCamila] = await Promise.all([
    makeLogoBuffer(),
    makeCoverBuffer(),
    makeAvatarBuffer('RS', '#5B2A4E'),
    makeAvatarBuffer('CL', '#C98B6B'),
  ]);
  const [logoUrl, coverUrl] = await Promise.all([
    uploadBranding(`${estId}/seed-logo.png`, logoBuf),
    uploadBranding(`${estId}/seed-cover.png`, coverBuf),
  ]);

  fail(
    'atualizar estabelecimento demo',
    (
      await admin
        .from('establishments')
        .update({
          description:
            'Barbearia e studio de beleza no coração de Pinheiros: cortes clássicos e modernos, barba, coloração e cuidados para todos os estilos. Atendimento com hora marcada, ambiente acolhedor e profissionais especializados.',
          whatsapp: '11987654321',
          instagram: '@studiomarinaduarte',
          facebook: 'studiomarinaduarte',
          address_street: 'Rua dos Pinheiros',
          address_number: '482',
          address_complement: 'Loja 3',
          address_neighborhood: 'Pinheiros',
          address_city: 'São Paulo',
          address_state: 'SP',
          address_zip: '05422-002',
          map_url: 'https://www.google.com/maps/search/?api=1&query=Rua+dos+Pinheiros+482+S%C3%A3o+Paulo',
          logo_url: logoUrl,
          cover_url: coverUrl,
          primary_color: '#5B2A4E',
          secondary_color: '#C98B6B',
          background_color: '#FAF7F2',
          timezone: TZ,
          slot_interval_minutes: 30,
          min_notice_minutes: 60,
          cancel_window_minutes: 120,
          max_advance_days: 60,
          is_published: true,
          onboarding_completed_at: new Date().toISOString(),
        })
        .eq('id', estId)
    ).error,
  );

  // Horário de funcionamento: ter–sex 09–19 (pausa 12–13 nos turnos), sáb 08–14.
  fail('limpar horários demo', (await admin.from('business_hours').delete().eq('establishment_id', estId)).error);
  const hoursRows = [];
  for (let wd = 2; wd <= 5; wd += 1) {
    hoursRows.push({ establishment_id: estId, weekday: wd, opens_at: '09:00', closes_at: '19:00' });
  }
  hoursRows.push({ establishment_id: estId, weekday: 6, opens_at: '08:00', closes_at: '14:00' });
  fail('horários demo', (await admin.from('business_hours').insert(hoursRows)).error);

  // Serviços
  const serviceRows = [
    { name: 'Corte Clássico', description: 'Corte na tesoura e máquina, finalização com produtos e toalha quente opcional.', duration_minutes: 40, price_cents: 4500, sort_order: 1 },
    { name: 'Corte + Barba', description: 'Combo completo: corte personalizado e barba desenhada com navalha.', duration_minutes: 60, price_cents: 7000, sort_order: 2 },
    { name: 'Barba Completa', description: 'Toalha quente, óleo, navalha e finalização com bálsamo.', duration_minutes: 30, price_cents: 3500, sort_order: 3 },
    { name: 'Corte Infantil', description: 'Atendimento com calma e paciência para crianças até 10 anos.', duration_minutes: 30, price_cents: 3500, sort_order: 4 },
    { name: 'Escova Modeladora', description: 'Lavagem, hidratação rápida e escova com acabamento profissional.', duration_minutes: 45, price_cents: 5500, sort_order: 5 },
    { name: 'Hidratação Capilar', description: 'Máscara nutritiva com massagem e finalização.', duration_minutes: 45, price_cents: 6500, sort_order: 6 },
    { name: 'Coloração', description: 'Coloração completa com produtos profissionais e tonalização.', duration_minutes: 90, price_cents: 14000, sort_order: 7 },
    { name: 'Platinado', description: 'Descoloração global, matização e tratamento reconstrutor.', duration_minutes: 150, price_cents: 22000, sort_order: 8 },
  ].map((s) => ({ ...s, establishment_id: estId }));
  const { data: servicesData, error: svcErr } = await admin.from('services').insert(serviceRows).select('id,name,duration_minutes,price_cents');
  fail('serviços demo', svcErr);
  const svc = Object.fromEntries(servicesData.map((s) => [s.name, s]));

  // Profissionais
  fail('limpar profissionais demo', (await admin.from('professionals').delete().eq('establishment_id', estId)).error);
  const avatarUrlRafael = await uploadBranding(`${estId}/seed-prof-rafael.png`, avatarRafael);
  const avatarUrlCamila = await uploadBranding(`${estId}/seed-prof-camila.png`, avatarCamila);
  const { data: profsData, error: profErr } = await admin
    .from('professionals')
    .insert([
      {
        establishment_id: estId,
        user_id: proUser.id,
        first_name: 'Rafael',
        last_name: 'Souza',
        email: 'pro@estiloflow.local',
        whatsapp: '11987650010',
        bio: 'Barbeiro há 12 anos, especialista em cortes clássicos, degradê e barba desenhada. Atende com hora marcada e adora conversar sobre futebol e música.',
        photo_url: avatarUrlRafael,
        color: '#5B2A4E',
        active: true,
        sort_order: 1,
      },
      {
        establishment_id: estId,
        first_name: 'Camila',
        last_name: 'Lima',
        email: 'camila.lima@studiomarinaduarte.local',
        whatsapp: '11987650011',
        bio: 'Colorista e especialista em cortes femininos, escovas e tratamentos capilares. Formada pelo Senac e apaixonada por transformar autoestima.',
        photo_url: avatarUrlCamila,
        color: '#C98B6B',
        active: true,
        sort_order: 2,
      },
    ])
    .select('id,first_name');
  fail('profissionais demo', profErr);
  const rafael = profsData.find((p) => p.first_name === 'Rafael');
  const camila = profsData.find((p) => p.first_name === 'Camila');
  const proIds = { rafael: rafael.id, camila: camila.id };

  fail(
    'vínculo do profissional',
    (
      await admin.from('establishment_members').insert({
        establishment_id: estId,
        user_id: proUser.id,
        role: 'professional',
        professional_id: rafael.id,
      })
    ).error,
  );

  // Serviços habilitados por profissional
  const rafaelServices = ['Corte Clássico', 'Corte + Barba', 'Barba Completa', 'Corte Infantil', 'Hidratação Capilar'];
  const camilaServices = Object.keys(svc);
  const psRows = [
    ...rafaelServices.map((name) => ({ establishment_id: estId, professional_id: rafael.id, service_id: svc[name].id })),
    ...camilaServices.map((name) => ({ establishment_id: estId, professional_id: camila.id, service_id: svc[name].id })),
  ];
  fail('serviços por profissional', (await admin.from('professional_services').insert(psRows)).error);

  // Turnos
  const shiftRows = [];
  for (let wd = 2; wd <= 5; wd += 1) {
    shiftRows.push({ establishment_id: estId, professional_id: rafael.id, weekday: wd, starts_at: '09:00', ends_at: '19:00', break_start: '12:00', break_end: '13:00' });
    shiftRows.push({ establishment_id: estId, professional_id: camila.id, weekday: wd, starts_at: '13:00', ends_at: '19:00', break_start: null, break_end: null });
  }
  shiftRows.push({ establishment_id: estId, professional_id: rafael.id, weekday: 6, starts_at: '08:00', ends_at: '14:00', break_start: null, break_end: null });
  shiftRows.push({ establishment_id: estId, professional_id: camila.id, weekday: 6, starts_at: '08:00', ends_at: '12:00', break_start: null, break_end: null });
  fail('turnos demo', (await admin.from('professional_shifts').insert(shiftRows)).error);

  // ── Clientes ────────────────────────────────────────────────────────────────
  const birthdayIn = (month, day) => `19${80 + (day % 15)}-${String(month).padStart(2, '0')}-${String(Math.min(day, 28)).padStart(2, '0')}`;
  const clientsSeed = [
    { name: 'Ana Beatriz Costa', phone: '11991110001', email: 'ana.costa@exemplo.local', birthdate: birthdayIn(CURRENT_MONTH, CURRENT_DAY), accepts_marketing: true, notes: 'Prefere corte na tesoura. Alérgica a henna.', tags: ['vip', 'clube'] },
    { name: 'Bruno Carvalho', phone: '11991110002', email: 'bruno.carvalho@exemplo.local', birthdate: birthdayIn(CURRENT_MONTH, Math.min(CURRENT_DAY + 3, 27)), accepts_marketing: true, notes: 'Degradê baixo, máquina 1 nas laterais.', tags: ['recorrente'] },
    { name: 'Carla Mendes', phone: '11991110003', email: 'carla.mendes@exemplo.local', birthdate: '1995-03-22', accepts_marketing: true, notes: 'Gosta de escova com ondas largas.', tags: ['sumida'] },
    { name: 'Diego Ferreira', phone: '11991110004', email: 'diego.ferreira@exemplo.local', birthdate: '1990-07-10', accepts_marketing: true, notes: 'Barba sempre com toalha quente.', tags: ['sumida'] },
    { name: 'Elisa Rocha', phone: '11991110005', email: 'elisa.rocha@exemplo.local', birthdate: '1985-11-02', accepts_marketing: true, notes: 'Cabelo com química — usar linha reconstrutora.', tags: ['sumida'] },
    { name: 'Felipe Almeida', phone: '11991110006', email: 'felipe.almeida@exemplo.local', birthdate: '1998-01-18', accepts_marketing: true, notes: 'Assinante do Clube Beleza 2x.', tags: ['clube'] },
    { name: 'Gabriela Nunes', phone: '11991110007', email: 'gabriela.nunes@exemplo.local', birthdate: '1993-05-09', accepts_marketing: false, notes: 'Não deseja receber mensagens promocionais.', tags: [] },
    { name: 'Henrique Lima', phone: '11991110008', email: 'henrique.lima@exemplo.local', birthdate: '1987-09-27', accepts_marketing: true, notes: 'Sempre agenda Corte + Barba.', tags: ['recorrente'] },
    { name: 'Isabela Martins', phone: '11991110009', email: 'isabela.martins@exemplo.local', birthdate: '1996-08-14', accepts_marketing: true, notes: '', tags: [] },
    { name: 'João Pedro Souza', phone: '11991110010', email: 'joao.souza@exemplo.local', birthdate: '2000-04-03', accepts_marketing: true, notes: 'Estudante — desconto combinado no Pix.', tags: [] },
    { name: 'Karina Oliveira', phone: '11991110011', email: 'karina.oliveira@exemplo.local', birthdate: birthdayIn(CURRENT_MONTH, Math.min(CURRENT_DAY + 6, 28)), accepts_marketing: true, notes: 'Assinante do Clube Beleza 2x (mensalidade em atraso).', tags: ['clube'] },
    { name: 'Lucas Pereira', phone: '11991110012', email: 'lucas.pereira@exemplo.local', birthdate: '1983-02-11', accepts_marketing: false, notes: 'Prefere atendimento no fim da tarde.', tags: [] },
  ];
  const { data: clientsData, error: clientsErr } = await admin
    .from('clients')
    .insert(clientsSeed.map((c) => ({ ...c, establishment_id: estId })))
    .select('id,name');
  fail('clientes demo', clientsErr);
  const clientId = Object.fromEntries(clientsData.map((c) => [c.name, c.id]));
  const cli = {
    ana: clientId['Ana Beatriz Costa'],
    bruno: clientId['Bruno Carvalho'],
    carla: clientId['Carla Mendes'],
    diego: clientId['Diego Ferreira'],
    elisa: clientId['Elisa Rocha'],
    felipe: clientId['Felipe Almeida'],
    gabriela: clientId['Gabriela Nunes'],
    henrique: clientId['Henrique Lima'],
    isabela: clientId['Isabela Martins'],
    joao: clientId['João Pedro Souza'],
    karina: clientId['Karina Oliveira'],
    lucas: clientId['Lucas Pereira'],
  };

  // ── Clube de assinaturas ────────────────────────────────────────────────────
  const { data: clubPlansData, error: clubErr } = await admin
    .from('club_plans')
    .insert([
      {
        establishment_id: estId,
        name: 'Clube Corte & Barba Ilimitado',
        description: 'Corte clássico, corte + barba e barba completa sem limite de vezes por mês. Economia para quem cuida do visual toda semana.',
        price_cents: 9990,
        cycle_months: 1,
        benefit_type: 'unlimited',
        credits_per_cycle: null,
        active: true,
        sort_order: 1,
      },
      {
        establishment_id: estId,
        name: 'Clube Beleza 2x',
        description: 'Dois atendimentos por mês entre corte clássico, escova modeladora e hidratação capilar.',
        price_cents: 7990,
        cycle_months: 1,
        benefit_type: 'credits',
        credits_per_cycle: 2,
        active: true,
        sort_order: 2,
      },
    ])
    .select('id,name,benefit_type');
  fail('planos do clube', clubErr);
  const clubUnlimited = clubPlansData.find((p) => p.benefit_type === 'unlimited');
  const clubCredits = clubPlansData.find((p) => p.benefit_type === 'credits');

  fail(
    'serviços do clube',
    (
      await admin.from('club_plan_services').insert([
        ...['Corte Clássico', 'Corte + Barba', 'Barba Completa'].map((n) => ({ club_plan_id: clubUnlimited.id, service_id: svc[n].id, establishment_id: estId })),
        ...['Corte Clássico', 'Escova Modeladora', 'Hidratação Capilar'].map((n) => ({ club_plan_id: clubCredits.id, service_id: svc[n].id, establishment_id: estId })),
      ])
    ).error,
  );

  const subStart = shiftMonthsKey(TODAY, 0, 1);
  const subEnd = addDaysKey(shiftMonthsKey(TODAY, 1, 1), -1);
  const overdueStart = shiftMonthsKey(TODAY, -1, 1);
  const overdueEnd = addDaysKey(subStart, -1);
  const { data: clubSubsData, error: clubSubsErr } = await admin
    .from('client_club_subscriptions')
    .insert([
      {
        establishment_id: estId,
        club_plan_id: clubUnlimited.id,
        client_id: cli.ana,
        status: 'active',
        started_at: addDaysKey(TODAY, -45),
        current_period_start: subStart,
        current_period_end: subEnd,
        credits_remaining: null,
        price_cents: 9990,
      },
      {
        establishment_id: estId,
        club_plan_id: clubCredits.id,
        client_id: cli.felipe,
        status: 'active',
        started_at: addDaysKey(TODAY, -30),
        current_period_start: subStart,
        current_period_end: subEnd,
        credits_remaining: 1,
        price_cents: 7990,
      },
      {
        establishment_id: estId,
        club_plan_id: clubCredits.id,
        client_id: cli.karina,
        status: 'overdue',
        started_at: addDaysKey(TODAY, -60),
        current_period_start: overdueStart,
        current_period_end: overdueEnd,
        credits_remaining: 0,
        price_cents: 7990,
      },
    ])
    .select('id,client_id,club_plan_id,price_cents');
  fail('assinantes do clube', clubSubsErr);
  const subAna = clubSubsData.find((s) => s.client_id === cli.ana);
  const subFelipe = clubSubsData.find((s) => s.client_id === cli.felipe);

  // Pagamentos do clube + receita no financeiro
  fail(
    'pagamentos do clube',
    (
      await admin.from('club_subscription_payments').insert([
        {
          establishment_id: estId,
          club_subscription_id: subAna.id,
          amount_cents: 9990,
          paid_at: new Date(Date.now() - 3 * 86400000).toISOString(),
          period_start: subStart,
          period_end: subEnd,
          notes: 'Mensalidade via Pix',
          created_by: owner.id,
        },
        {
          establishment_id: estId,
          club_subscription_id: subFelipe.id,
          amount_cents: 7990,
          paid_at: new Date(Date.now() - 5 * 86400000).toISOString(),
          period_start: subStart,
          period_end: subEnd,
          notes: 'Mensalidade via cartão',
          created_by: owner.id,
        },
      ])
    ).error,
  );

  // ── Categorias financeiras extras ───────────────────────────────────────────
  const { data: categoriesData, error: catErr } = await admin
    .from('finance_categories')
    .select('id,name,kind')
    .eq('establishment_id', estId);
  fail('categorias', catErr);
  const findCat = (kind, name) => categoriesData.find((c) => c.kind === kind && c.name === name)?.id;
  let catProductSales = findCat('income', 'Vendas de produtos');
  if (!catProductSales) {
    const { data, error } = await admin
      .from('finance_categories')
      .insert({ establishment_id: estId, name: 'Vendas de produtos', kind: 'income' })
      .select('id')
      .single();
    fail('categoria de vendas', error);
    catProductSales = data.id;
  }
  const cat = {
    servicos: findCat('income', 'Serviços'),
    clube: findCat('income', 'Clube de assinaturas'),
    produtosVenda: catProductSales,
    produtos: findCat('expense', 'Produtos'),
    aluguel: findCat('expense', 'Aluguel'),
    marketing: findCat('expense', 'Marketing'),
    outros: findCat('expense', 'Outros'),
  };

  fail(
    'receita do clube',
    (
      await admin.from('finance_entries').insert([
        {
          establishment_id: estId,
          type: 'income',
          category_id: cat.clube,
          description: 'Mensalidade Clube Corte & Barba Ilimitado — Ana Beatriz Costa',
          amount_cents: 9990,
          occurred_on: TODAY,
          payment_method: 'Pix',
          club_subscription_id: subAna.id,
          origin: 'club',
          notes: '',
          created_by: owner.id,
        },
        {
          establishment_id: estId,
          type: 'income',
          category_id: cat.clube,
          description: 'Mensalidade Clube Beleza 2x — Felipe Almeida',
          amount_cents: 7990,
          occurred_on: TODAY,
          payment_method: 'Cartão de crédito',
          club_subscription_id: subFelipe.id,
          origin: 'club',
          notes: '',
          created_by: owner.id,
        },
      ])
    ).error,
  );

  // ── Agendamentos ────────────────────────────────────────────────────────────
  const { data: holidaysData } = await admin.from('holidays').select('date').eq('establishment_id', estId);
  const holidaySet = new Set((holidaysData ?? []).map((h) => h.date));
  const isWeekdayOpen = (key) => {
    const wd = weekdayOfKey(key);
    return wd >= 2 && wd <= 5 && !holidaySet.has(key);
  };
  const nextOpenDays = (count) => {
    const out = [];
    let cursor = addDaysKey(TODAY, 1);
    for (let i = 0; i < 90 && out.length < count; i += 1) {
      if (isWeekdayOpen(cursor)) out.push(cursor);
      cursor = addDaysKey(cursor, 1);
    }
    return out;
  };
  const prevOpenDays = (count) => {
    const out = [];
    let cursor = addDaysKey(TODAY, -1);
    for (let i = 0; i < 90 && out.length < count; i += 1) {
      if (isWeekdayOpen(cursor)) out.push(cursor);
      cursor = addDaysKey(cursor, -1);
    }
    return out;
  };
  const prevOpenDayAtLeast = (minDaysAgo) => {
    let cursor = addDaysKey(TODAY, -minDaysAgo);
    for (let i = 0; i < 30; i += 1) {
      if (isWeekdayOpen(cursor)) return cursor;
      cursor = addDaysKey(cursor, -1);
    }
    return cursor;
  };

  const past = prevOpenDays(5);
  const future = nextOpenDays(4);

  async function insertAppt({
    dayKey,
    time,
    profKey,
    serviceName,
    clientKey,
    status = 'scheduled',
    source = 'panel',
    covered = false,
    clubSubId = null,
    notes = '',
    confirmed = false,
    confirmationSent = false,
  }) {
    const profId = proIds[profKey];
    const service = svc[serviceName];
    const startsAt = localToIso(dayKey, time, TZ);
    const endsAt = new Date(new Date(startsAt).getTime() + service.duration_minutes * 60000).toISOString();
    const row = {
      establishment_id: estId,
      professional_id: profId,
      service_id: service.id,
      client_id: cli[clientKey],
      service_name: serviceName,
      duration_minutes: service.duration_minutes,
      price_cents: service.price_cents,
      starts_at: startsAt,
      ends_at: endsAt,
      status,
      source,
      notes,
      covered_by_club: covered,
      club_subscription_id: clubSubId,
      created_by: source === 'public' ? null : owner.id,
      client_confirmed_at: confirmed ? new Date().toISOString() : null,
      confirmation_sent_at: confirmationSent || confirmed ? new Date(Date.now() - 86400000).toISOString() : null,
      canceled_at: status === 'canceled' ? new Date(Date.now() - 3600000).toISOString() : null,
      canceled_by: status === 'canceled' ? 'client' : null,
      cancel_reason: status === 'canceled' ? 'Imprevisto de trabalho' : null,
    };
    const { data, error } = await admin.from('appointments').insert(row).select('id').single();
    fail(`agendamento ${dayKey} ${time} (${serviceName})`, error);
    return { id: data.id, dayKey, status, covered, startsAt };
  }

  async function fixServiceEntryDate(appt) {
    if (appt.status !== 'completed' || appt.covered) return;
    await admin
      .from('finance_entries')
      .update({
        occurred_on: appt.dayKey,
        payment_method: appt.id.charCodeAt(0) % 2 === 0 ? 'Pix' : 'Cartão de crédito',
      })
      .eq('appointment_id', appt.id)
      .eq('origin', 'service');
  }

  // Atendimentos concluídos recentes (receita realizada).
  const recentCompleted = [];
  recentCompleted.push(await insertAppt({ dayKey: past[0], time: '10:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'ana', status: 'completed', source: 'public', confirmed: true }));
  recentCompleted.push(await insertAppt({ dayKey: past[0], time: '14:00', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'felipe', status: 'completed' }));
  recentCompleted.push(await insertAppt({ dayKey: past[0], time: '15:00', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'isabela', status: 'completed', source: 'public' }));
  recentCompleted.push(await insertAppt({ dayKey: past[0], time: '16:30', profKey: 'camila', serviceName: 'Hidratação Capilar', clientKey: 'gabriela', status: 'completed' }));
  recentCompleted.push(await insertAppt({ dayKey: past[1], time: '09:30', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'henrique', status: 'completed', source: 'public', confirmed: true }));
  recentCompleted.push(await insertAppt({ dayKey: past[1], time: '13:30', profKey: 'rafael', serviceName: 'Corte Infantil', clientKey: 'joao', status: 'completed' }));
  recentCompleted.push(await insertAppt({ dayKey: past[1], time: '14:00', profKey: 'camila', serviceName: 'Coloração', clientKey: 'karina', status: 'completed' }));
  recentCompleted.push(await insertAppt({ dayKey: past[1], time: '16:00', profKey: 'camila', serviceName: 'Corte Clássico', clientKey: 'ana', status: 'completed', source: 'public' }));
  recentCompleted.push(await insertAppt({ dayKey: past[2], time: '10:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'bruno', status: 'completed' }));
  recentCompleted.push(await insertAppt({ dayKey: past[2], time: '13:30', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'ana', status: 'completed' }));
  recentCompleted.push(await insertAppt({ dayKey: past[2], time: '15:00', profKey: 'camila', serviceName: 'Hidratação Capilar', clientKey: 'gabriela', status: 'completed' }));
  // Atendimentos cobertos pelo clube (não geram receita de serviço).
  recentCompleted.push(await insertAppt({ dayKey: past[3], time: '11:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'ana', status: 'completed', covered: true, clubSubId: subAna.id }));
  recentCompleted.push(await insertAppt({ dayKey: past[3], time: '14:00', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'felipe', status: 'completed', covered: true, clubSubId: subFelipe.id }));
  // Um no-show e um cancelado para a agenda ficar realista.
  await insertAppt({ dayKey: past[3], time: '09:00', profKey: 'rafael', serviceName: 'Barba Completa', clientKey: 'diego', status: 'no_show' });
  await insertAppt({ dayKey: past[2], time: '17:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'lucas', status: 'canceled' });

  // Hoje: atendimentos já concluídos (se hoje for dia útil ter–sex).
  if (isWeekdayOpen(TODAY)) {
    recentCompleted.push(await insertAppt({ dayKey: TODAY, time: '09:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'bruno', status: 'completed' }));
    recentCompleted.push(await insertAppt({ dayKey: TODAY, time: '10:30', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'henrique', status: 'completed', source: 'public', confirmed: true }));
    recentCompleted.push(await insertAppt({ dayKey: TODAY, time: '13:30', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'isabela', status: 'completed' }));
  }
  for (const appt of recentCompleted) await fixServiceEntryDate(appt);

  // Clientes sumidos: última visita há 70–100 dias.
  const old1 = prevOpenDayAtLeast(70);
  const old2 = prevOpenDayAtLeast(95);
  const oldCompleted = [
    await insertAppt({ dayKey: old1, time: '10:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'carla', status: 'completed' }),
    await insertAppt({ dayKey: old1, time: '14:00', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'diego', status: 'completed' }),
    await insertAppt({ dayKey: old2, time: '15:00', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'elisa', status: 'completed' }),
  ];
  for (const appt of oldCompleted) await fixServiceEntryDate(appt);

  // Próximos agendamentos (agenda futura).
  if (future.length < 4) log('aviso: poucos dias úteis futuros encontrados para agendamentos');
  await insertAppt({ dayKey: future[0], time: '09:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'felipe', source: 'public', confirmationSent: true });
  await insertAppt({ dayKey: future[0], time: '10:30', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'bruno', source: 'public', confirmed: true });
  await insertAppt({ dayKey: future[0], time: '14:00', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'isabela' });
  await insertAppt({ dayKey: future[0], time: '15:30', profKey: 'camila', serviceName: 'Hidratação Capilar', clientKey: 'gabriela' });
  await insertAppt({ dayKey: future[1], time: '09:00', profKey: 'rafael', serviceName: 'Barba Completa', clientKey: 'henrique' });
  await insertAppt({ dayKey: future[1], time: '13:30', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'joao', source: 'walkin' });
  await insertAppt({ dayKey: future[1], time: '14:00', profKey: 'camila', serviceName: 'Coloração', clientKey: 'karina', source: 'public', confirmationSent: true });
  await insertAppt({ dayKey: future[1], time: '16:00', profKey: 'camila', serviceName: 'Corte Clássico', clientKey: 'ana', covered: true, clubSubId: subAna.id });
  await insertAppt({ dayKey: future[2], time: '10:00', profKey: 'rafael', serviceName: 'Corte Clássico', clientKey: 'lucas', notes: 'Cliente prefere fim da tarde — confirmar horário.' });
  await insertAppt({ dayKey: future[2], time: '15:00', profKey: 'camila', serviceName: 'Escova Modeladora', clientKey: 'felipe', source: 'public', confirmed: true });
  await insertAppt({ dayKey: future[3], time: '09:00', profKey: 'rafael', serviceName: 'Corte + Barba', clientKey: 'henrique' });
  await insertAppt({ dayKey: future[3], time: '11:00', profKey: 'camila', serviceName: 'Platinado', clientKey: 'karina' });

  // Bloqueio de agenda (compromisso pessoal da Camila).
  const blockStart = localToIso(future[2], '16:00', TZ);
  const blockEnd = localToIso(future[2], '17:30', TZ);
  fail(
    'bloqueio de agenda',
    (
      await admin.from('schedule_blocks').insert({
        establishment_id: estId,
        professional_id: camila.id,
        starts_at: blockStart,
        ends_at: blockEnd,
        reason: 'Compromisso pessoal',
        created_by: owner.id,
      })
    ).error,
  );

  // ── Fila de espera ──────────────────────────────────────────────────────────
  const nowMs = Date.now();
  fail(
    'fila',
    (
      await admin.from('queue_entries').insert([
        {
          establishment_id: estId,
          client_id: cli.bruno,
          client_name: 'Bruno Carvalho',
          client_phone: '11991110002',
          service_id: svc['Corte Clássico'].id,
          professional_id: rafael.id,
          status: 'in_service',
          notes: 'Chegou 15 minutos antes.',
          created_by: owner.id,
          started_at: new Date(nowMs - 15 * 60000).toISOString(),
          created_at: new Date(nowMs - 40 * 60000).toISOString(),
        },
        {
          establishment_id: estId,
          client_id: cli.lucas,
          client_name: 'Lucas Pereira',
          client_phone: '11991110012',
          service_id: svc['Corte Clássico'].id,
          professional_id: rafael.id,
          status: 'waiting',
          notes: 'Aguardando o Rafael terminar.',
          created_by: owner.id,
          created_at: new Date(nowMs - 25 * 60000).toISOString(),
        },
        {
          establishment_id: estId,
          client_name: 'Thiago Nogueira',
          client_phone: '11988887777',
          service_id: svc['Barba Completa'].id,
          professional_id: rafael.id,
          status: 'waiting',
          notes: 'Walk-in — sem cadastro.',
          created_by: owner.id,
          created_at: new Date(nowMs - 12 * 60000).toISOString(),
        },
        {
          establishment_id: estId,
          client_name: 'Renata Dias',
          client_phone: '11977776666',
          service_id: svc['Escova Modeladora'].id,
          professional_id: camila.id,
          status: 'waiting',
          notes: '',
          created_by: owner.id,
          created_at: new Date(nowMs - 6 * 60000).toISOString(),
        },
        {
          establishment_id: estId,
          client_id: cli.felipe,
          client_name: 'Felipe Almeida',
          client_phone: '11991110006',
          service_id: svc['Corte Clássico'].id,
          professional_id: camila.id,
          status: 'done',
          notes: '',
          created_by: owner.id,
          started_at: new Date(nowMs - 95 * 60000).toISOString(),
          finished_at: new Date(nowMs - 55 * 60000).toISOString(),
          created_at: new Date(nowMs - 110 * 60000).toISOString(),
        },
      ])
    ).error,
  );

  // ── Estoque ─────────────────────────────────────────────────────────────────
  const productsSeed = [
    { name: 'Pomada Modeladora Matte 120g', category: 'Cabelo', sku: 'POM-001', unit: 'un', cost_cents: 1800, sale_price_cents: 3500, min_stock: 4, initial: 12 },
    { name: 'Shampoo Anticaspa 300ml', category: 'Cabelo', sku: 'SHM-002', unit: 'un', cost_cents: 2400, sale_price_cents: 4890, min_stock: 6, initial: 4 },
    { name: 'Lâmina de Barbear (caixa 10)', category: 'Barba', sku: 'LAM-003', unit: 'cx', cost_cents: 1500, sale_price_cents: 3000, min_stock: 10, initial: 30 },
    { name: 'Álcool 70% 500ml', category: 'Higiene', sku: 'ALC-004', unit: 'un', cost_cents: 900, sale_price_cents: 1600, min_stock: 3, initial: 3 },
    { name: 'Toalha Descartável (pacote 100)', category: 'Higiene', sku: 'TOA-005', unit: 'pct', cost_cents: 2200, sale_price_cents: 3900, min_stock: 5, initial: 2 },
    { name: 'Tintura Profissional Castanho 7.0', category: 'Coloração', sku: 'TIN-006', unit: 'un', cost_cents: 2800, sale_price_cents: 5500, min_stock: 6, initial: 18 },
    { name: 'Bálsamo Pós-Barba 100ml', category: 'Barba', sku: 'BAL-007', unit: 'un', cost_cents: 2100, sale_price_cents: 4200, min_stock: 4, initial: 9 },
  ];
  const { data: productsData, error: prodErr } = await admin
    .from('inventory_products')
    .insert(productsSeed.map((p) => ({ establishment_id: estId, name: p.name, category: p.category, sku: p.sku, unit: p.unit, cost_cents: p.cost_cents, sale_price_cents: p.sale_price_cents, min_stock: p.min_stock, stock_quantity: 0, active: true })))
    .select('id,name');
  fail('produtos de estoque', prodErr);
  const productId = Object.fromEntries(productsData.map((p) => [p.name, p.id]));
  fail(
    'movimentações de estoque',
    (
      await admin.from('inventory_movements').insert(
        productsSeed.map((p) => ({
          establishment_id: estId,
          product_id: productId[p.name],
          type: 'in',
          quantity: p.initial,
          reason: 'Estoque inicial — compra de fornecedor',
          unit_cost_cents: p.cost_cents,
          created_by: owner.id,
          created_at: new Date(nowMs - 12 * 86400000).toISOString(),
        })),
      )
    ).error,
  );

  // ── Financeiro manual (meses anteriores e despesas do mês atual) ───────────
  const manualEntries = [];
  for (let i = 1; i <= 5; i += 1) {
    const ym = shiftMonthsKey(TODAY, -i);
    manualEntries.push(
      { type: 'income', category_id: cat.produtosVenda, description: 'Vendas de produtos e pacotes', amount_cents: 95000 + i * 11000, occurred_on: `${ym}-10`, payment_method: 'Pix', notes: '' },
      { type: 'expense', category_id: cat.aluguel, description: 'Aluguel do espaço', amount_cents: 180000, occurred_on: `${ym}-05`, payment_method: 'Transferência', notes: '' },
      { type: 'expense', category_id: cat.produtos, description: 'Compra de produtos e materiais', amount_cents: 54000 + i * 3500, occurred_on: `${ym}-12`, payment_method: 'Cartão de crédito', notes: '' },
      { type: 'expense', category_id: cat.outros, description: 'Energia, água e internet', amount_cents: 43000, occurred_on: `${ym}-20`, payment_method: 'Débito automático', notes: '' },
    );
    if (i % 2 === 1) {
      manualEntries.push({ type: 'expense', category_id: cat.marketing, description: 'Anúncios no Instagram', amount_cents: 25000, occurred_on: `${ym}-18`, payment_method: 'Cartão de crédito', notes: '' });
    }
  }
  const saleDay = CURRENT_DAY >= 3 ? `${TODAY.slice(0, 8)}03` : TODAY;
  manualEntries.push(
    { type: 'income', category_id: cat.produtosVenda, description: 'Venda de pomadas e shampoos (balcão)', amount_cents: 19500, occurred_on: saleDay, payment_method: 'Pix', notes: '' },
    { type: 'expense', category_id: cat.aluguel, description: 'Aluguel do espaço', amount_cents: 180000, occurred_on: TODAY, payment_method: 'Transferência', notes: '' },
    { type: 'expense', category_id: cat.produtos, description: 'Compra de produtos de revenda', amount_cents: 85000, occurred_on: TODAY, payment_method: 'Cartão de crédito', notes: 'Reposição de pomadas, shampoos e toalhas.' },
    { type: 'expense', category_id: cat.marketing, description: 'Impulsionamento de publicações', amount_cents: 18000, occurred_on: TODAY, payment_method: 'Cartão de crédito', notes: '' },
  );
  fail(
    'lançamentos financeiros manuais',
    (
      await admin.from('finance_entries').insert(
        manualEntries.map((e) => ({
          ...e,
          establishment_id: estId,
          origin: 'manual',
          created_by: owner.id,
        })),
      )
    ).error,
  );

  // ── CRM ─────────────────────────────────────────────────────────────────────
  const { data: campaignData, error: campErr } = await admin
    .from('crm_campaigns')
    .insert([
      {
        establishment_id: estId,
        name: 'Reativação — clientes sumidos',
        subject: 'Sentimos sua falta no Studio Marina Duarte ✂️',
        body: 'Faz um tempinho que você não passa por aqui e sentimos sua falta!\n\nPreparamos uma condição especial para o seu retorno: 15% de desconto no seu próximo corte ou escova. Agende pelo link da nossa página e use o cupom VOLTEI15.',
        segment: 'inactive',
        segment_days: 60,
        promo_code: 'VOLTEI15',
        status: 'sent',
        recipients_count: 2,
        sent_at: new Date(nowMs - 2 * 86400000).toISOString(),
        created_by: owner.id,
      },
      {
        establishment_id: estId,
        name: 'Aniversariantes do mês',
        subject: 'Parabéns! Seu presente de aniversário está te esperando 🎁',
        body: 'Feliz aniversário! Para comemorar com você, preparamos um presente especial: 10% de desconto em qualquer serviço durante o mês do seu aniversário.\n\nAgende seu horário e apresente o cupom PARABENS10.',
        segment: 'birthday',
        segment_days: 60,
        promo_code: 'PARABENS10',
        status: 'draft',
        recipients_count: 0,
        created_by: owner.id,
      },
    ])
    .select('id,name');
  fail('campanhas de CRM', campErr);
  const sentCampaign = campaignData.find((c) => c.name.includes('Reativação'));
  fail(
    'destinatários da campanha',
    (
      await admin.from('crm_campaign_recipients').insert([
        { campaign_id: sentCampaign.id, establishment_id: estId, client_id: cli.carla, email: 'carla.mendes@exemplo.local', status: 'sent' },
        { campaign_id: sentCampaign.id, establishment_id: estId, client_id: cli.diego, email: 'diego.ferreira@exemplo.local', status: 'sent' },
      ])
    ).error,
  );

  // ── Caixa de e-mails de desenvolvimento (/dev/emails) ──────────────────────
  const outboxHtml = (preheader, title, paragraphs, cta) => `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#FAF7F2;font-family:Arial,Helvetica,sans-serif;color:#1B1A1F;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAF7F2;padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #ece6dc;">
<tr><td style="background:#5B2A4E;padding:26px 30px;color:#FAF7F2;font-size:20px;font-weight:bold;">EstiloFlow</td></tr>
<tr><td style="padding:30px;">
<p style="margin:0 0 14px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#C98B6B;font-weight:bold;">${preheader}</p>
<h1 style="margin:0 0 16px;font-size:23px;line-height:1.3;color:#1B1A1F;">${title}</h1>
${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3d3a44;">${p}</p>`).join('')}
${cta ? `<p style="margin:24px 0 8px;"><a href="${cta.url}" style="display:inline-block;background:#5B2A4E;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:13px 22px;border-radius:10px;">${cta.label}</a></p>` : ''}
</td></tr>
<tr><td style="padding:18px 30px;background:#FAF7F2;font-size:12px;color:#8a8492;">Você recebeu este e-mail porque tem um cadastro no EstiloFlow.</td></tr>
</table></td></tr></table></body></html>`;

  fail(
    'e-mails de exemplo',
    (
      await admin.from('email_outbox').insert([
        {
          to_email: 'demo@estiloflow.local',
          subject: 'Bem-vinda ao EstiloFlow — seu teste grátis de 3 meses começou!',
          template: 'welcome',
          html: outboxHtml(
            'Boas-vindas',
            'Seu teste gratuito de 3 meses começou 🎉',
            [
              'Olá, <strong>Marina</strong>! Que bom ter o <strong>Studio Marina Duarte</strong> com a gente.',
              'Durante os próximos 90 dias você tem acesso completo ao plano Premium: página pública de agendamento, agenda inteligente, modo profissional, fila, clube de assinaturas, estoque, financeiro e CRM.',
              'Comece publicando sua página e cadastrando seus serviços. Qualquer dúvida, é só responder este e-mail.',
            ],
            { label: 'Abrir meu painel', url: 'http://localhost:3000/painel' },
          ),
          text_content: 'Bem-vinda ao EstiloFlow! Seu teste gratuito de 3 meses começou. Acesse o painel em http://localhost:3000/painel',
          status: 'dev',
          provider: 'console',
          created_at: new Date(nowMs - 3 * 3600000).toISOString(),
        },
        {
          to_email: 'ana.costa@exemplo.local',
          subject: 'Agendamento confirmado: Corte Clássico no Studio Marina Duarte',
          template: 'booking_confirmation',
          html: outboxHtml(
            'Agendamento confirmado',
            'Tudo certo para o seu Corte Clássico! ✂️',
            [
              'Olá, <strong>Ana Beatriz Costa</strong>! Seu horário no <strong>Studio Marina Duarte</strong> está reservado.',
              '<strong>Serviço:</strong> Corte Clássico (40 min) · <strong>Profissional:</strong> Rafael Souza<br><strong>Quando:</strong> próximo dia útil às 10:00<br><strong>Onde:</strong> Rua dos Pinheiros, 482 — Loja 3, Pinheiros, São Paulo/SP',
              'Se precisar remarcar ou cancelar, use o link de gestão do seu agendamento com até 2 horas de antecedência.',
            ],
            { label: 'Gerenciar meu agendamento', url: 'http://localhost:3000/meus-agendamentos' },
          ),
          text_content: 'Agendamento confirmado no Studio Marina Duarte. Gerencie em http://localhost:3000/meus-agendamentos',
          status: 'dev',
          provider: 'console',
          created_at: new Date(nowMs - 2 * 3600000).toISOString(),
        },
      ])
    ).error,
  );

  // ── Segundo estabelecimento (Essencial, rascunho) ───────────────────────────
  console.log('Criando Espaço Sol (Essencial)…');
  const { data: soloCreated, error: soloErr } = await admin.rpc('create_establishment_for_owner', {
    p_user_id: solo.id,
    p_name: 'Espaço Sol Unhas & Cabelo',
    p_document: makeCpf(987654321),
    p_document_type: 'cpf',
    p_email: 'solo@estiloflow.local',
    p_phone: '11976543210',
    p_instagram: '@espacosounhas',
    p_plan_slug: 'essencial',
    p_slug: 'espaco-sol',
  });
  fail('criar estabelecimento solo', soloErr);
  const soloEstId = soloCreated.establishment_id;
  fail(
    'atualizar estabelecimento solo',
    (
      await admin
        .from('establishments')
        .update({
          description: 'Manicure, pedicure e cabelo com atendimento acolhedor em Moema. Agende seu horário online.',
          whatsapp: '11976543210',
          instagram: '@espacosounhas',
          address_street: 'Avenida Pavão',
          address_number: '120',
          address_neighborhood: 'Moema',
          address_city: 'São Paulo',
          address_state: 'SP',
          address_zip: '04516-010',
          primary_color: '#2E5E5B',
          secondary_color: '#D4A853',
          background_color: '#FAF7F2',
          is_published: false,
        })
        .eq('id', soloEstId)
    ).error,
  );
  fail(
    'serviços solo',
    (
      await admin.from('services').insert([
        { establishment_id: soloEstId, name: 'Manicure', description: 'Cutilagem e esmaltação tradicional.', duration_minutes: 45, price_cents: 4500, sort_order: 1 },
        { establishment_id: soloEstId, name: 'Pedicure', description: 'Cutilagem e esmaltação dos pés.', duration_minutes: 50, price_cents: 5000, sort_order: 2 },
        { establishment_id: soloEstId, name: 'Corte Feminino', description: 'Corte, lavagem e finalização.', duration_minutes: 60, price_cents: 8500, sort_order: 3 },
      ])
    ).error,
  );

  // ── Resumo ──────────────────────────────────────────────────────────────────
  console.log('\nSeed concluído com sucesso!\n');
  const info = [
    ['Administrador da plataforma', 'admin@estiloflow.local', '/admin'],
    ['Proprietária (Premium, publicado)', 'demo@estiloflow.local', '/painel'],
    ['Profissional (Rafael Souza)', 'pro@estiloflow.local', '/profissional'],
    ['Proprietária (Essencial, rascunho)', 'solo@estiloflow.local', '/painel'],
  ];
  for (const [role, email, path] of info) log(`${role.padEnd(36)} ${email}  senha ${PASSWORD}  → ${path}`);
  log(`Página pública: http://localhost:3000/e/${created.slug}`);
  log(`Caixa de e-mails (dev): http://localhost:3000/dev/emails`);
  console.log('');
}

main().catch((err) => {
  console.error('\nFalha no seed de demonstração:', err.message ?? err);
  process.exit(1);
});
