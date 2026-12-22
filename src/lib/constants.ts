import type { FeatureKey } from './types';

export const APP_NAME = 'EstiloFlow';
export const APP_TAGLINE = 'Sua agenda, seus clientes e seu negócio de beleza em um só lugar.';

export const FEATURE_LABELS: Record<FeatureKey, { name: string; short: string; description: string }> = {
  finance: {
    name: 'Financeiro completo',
    short: 'Financeiro',
    description: 'Receitas automáticas por atendimento, despesas por categoria, lucro, ticket médio e gráficos.',
  },
  inventory: {
    name: 'Controle de estoque',
    short: 'Estoque',
    description: 'Produtos, entradas, saídas, ajustes e alerta de estoque mínimo.',
  },
  club: {
    name: 'Clube de assinaturas',
    short: 'Clube',
    description: 'Planos mensais para seus clientes com atendimentos ilimitados ou por créditos.',
  },
  crm: {
    name: 'CRM e campanhas',
    short: 'CRM',
    description: 'Segmentos de aniversariantes e clientes inativos, além de envio de promoções por e-mail.',
  },
};

export const ESSENCIAL_MARKETING_FEATURES = [
  'Página pública do estabelecimento com link próprio',
  'Agendamento online 24h com prevenção de conflitos',
  'Serviços, profissionais, horários, intervalos e feriados',
  'Agenda completa para proprietário e profissionais',
  'Fila de espera e atendimento por ordem de chegada',
  'Histórico de clientes e confirmação por e-mail',
  'Acesso do profissional com agenda e cadastro próprios',
  'Aplicativo instalável (PWA) no celular e no computador',
];

export const PREMIUM_EXTRA_FEATURES = [
  'Financeiro completo: receitas, despesas, lucro e gráficos',
  'Controle de estoque com movimentações e alertas',
  'Clube de assinaturas (ilimitado ou créditos)',
  'CRM com aniversariantes, clientes inativos e campanhas',
  'Relatórios de serviços mais realizados e ticket médio',
];

export const BOOKING_SOURCES = ['public', 'panel', 'professional', 'walkin'] as const;

export const STOCK_UNITS = ['un', 'ml', 'l', 'g', 'kg', 'cx', 'pct'] as const;

export const SEGMENT_LABELS: Record<string, string> = {
  inactive: 'Clientes inativos',
  birthday: 'Aniversariantes do mês',
  all: 'Todos os clientes com e-mail',
};

export const PAYMENT_METHOD_SUGGESTIONS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Vale-presente'];
