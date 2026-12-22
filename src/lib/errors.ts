export const ERROR_MESSAGES: Record<string, string> = {
  // Cadastro / autenticação
  EMAIL_INVALIDO: 'Informe um e-mail válido.',
  TELEFONE_INVALIDO: 'Informe um telefone/WhatsApp válido com DDD.',
  DOCUMENTO_INVALIDO: 'Informe um CPF ou CNPJ válido.',
  DOCUMENTO_OBRIGATORIO: 'Informe seu CPF ou CNPJ.',
  DOCUMENTO_JA_CADASTRADO: 'Já existe um estabelecimento cadastrado com este CPF/CNPJ.',
  PROPRIETARIO_JA_POSSUI_ESTABELECIMENTO: 'Sua conta já possui um estabelecimento cadastrado.',
  PLANO_INVALIDO: 'Plano indisponível. Escolha outro plano.',
  NOME_ESTABELECIMENTO: 'Informe o nome do estabelecimento (mínimo de 2 caracteres).',
  NOME_INVALIDO: 'Informe um nome válido.',
  SENHA_CURTA: 'A senha deve ter pelo menos 8 caracteres.',
  SENHA_INVALIDA: 'E-mail ou senha incorretos.',
  SENHAS_DIFERENTES: 'As senhas não conferem. Digite a mesma senha nos dois campos.',
  EMAIL_JA_CADASTRADO: 'Já existe uma conta com este e-mail. Faça login.',
  JA_EXISTE_CONTA: 'Já existe uma conta com este e-mail. Faça login para continuar.',
  CODIGO_INVALIDO: 'Código incorreto. Confira e tente novamente.',
  CODIGO_EXPIRADO: 'Código expirado. Solicite um novo código.',
  CODIGO_TENTATIVAS: 'Muitas tentativas incorretas. Solicite um novo código.',
  CODIGO_NAO_ENCONTRADO: 'Código não encontrado. Solicite um novo código.',
  VERIFICACAO_EXPIRADA: 'Solicitação expirada. Refaça o cadastro.',
  MUITAS_SOLICITACOES: 'Aguarde um minuto antes de solicitar um novo código.',
  CONVITE_INVALIDO: 'Convite inválido.',
  CONVITE_EXPIRADO: 'Este convite expirou. Peça um novo convite ao estabelecimento.',
  CONVITE_USADO: 'Este convite já foi utilizado. Faça login.',
  CONVITE_EMAIL_DIVERGENTE: 'Este convite pertence a outro e-mail. Entre com o e-mail convidado.',
  EMAIL_ENVIO_FALHOU: 'Não foi possível enviar o e-mail agora. Tente novamente em instantes.',
  // Acesso e permissões
  SEM_PERMISSAO: 'Você não tem permissão para realizar esta ação.',
  SEM_ACESSO: 'Faça login para continuar.',
  ACESSO_BLOQUEADO: 'O acesso está bloqueado por falta de pagamento. Regularize a assinatura para continuar.',
  RECURSO_PREMIUM: 'Este recurso faz parte do plano Premium. Faça upgrade para utilizá-lo.',
  ESTABELECIMENTO_INDISPONIVEL: 'Este estabelecimento não está aceitando agendamentos no momento.',
  // Agenda
  HORARIO_INDISPONIVEL: 'Este horário não está mais disponível. Escolha outro horário.',
  FORA_DO_PRAZO_DE_CANCELAMENTO: 'O prazo para cancelar este agendamento já passou. Fale com o estabelecimento.',
  FORA_DO_PRAZO_DE_REMARCACAO: 'O prazo para remarcar este agendamento já passou. Fale com o estabelecimento.',
  AGENDAMENTO_NAO_ENCONTRADO: 'Agendamento não encontrado.',
  AGENDAMENTO_NAO_CANCELAVEL: 'Este agendamento não pode mais ser cancelado.',
  AGENDAMENTO_NAO_REMARCAVEL: 'Este agendamento não pode mais ser remarcado.',
  PROFISSIONAL_NAO_HABILITADO: 'Este profissional não está habilitado para realizar o serviço escolhido.',
  PROFISSIONAL_INVALIDO: 'Profissional inválido ou inativo.',
  SERVICO_INVALIDO: 'Serviço inválido ou inativo.',
  CLIENTE_INVALIDO: 'Cliente inválido.',
  CONTATO_OBRIGATORIO: 'Informe pelo menos um telefone/WhatsApp ou e-mail.',
  DATA_NASCIMENTO_OBRIGATORIA: 'Informe sua data de nascimento.',
  DATA_NASCIMENTO_INVALIDA: 'Informe uma data de nascimento válida.',
  STATUS_INVALIDO: 'Status de agendamento inválido.',
  TRANSICAO_INVALIDA: 'Este agendamento já foi finalizado e não pode ser alterado.',
  ATENDIMENTO_CONCLUIDO_IMUTAVEL: 'Atendimento concluído não pode ser alterado.',
  TURNO_FORA_DO_FUNCIONAMENTO: 'O turno precisa estar dentro do horário de funcionamento do estabelecimento.',
  TURNOS_SOBREPOSTOS: 'Há turnos sobrepostos no mesmo dia para este profissional.',
  HORARIOS_SOBREPOSTOS: 'Há períodos de funcionamento sobrepostos no mesmo dia.',
  HORARIO_INVALIDO: 'Horário inválido. Use o formato HH:MM.',
  TURNO_INVALIDO: 'Turno inválido: verifique início, fim e intervalo.',
  // Financeiro / estoque / clube
  ESTOQUE_INSUFICIENTE: 'Estoque insuficiente para realizar esta saída.',
  PRODUTO_INVALIDO: 'Produto inválido.',
  QUANTIDADE_INVALIDA: 'Informe uma quantidade válida.',
  VALOR_INVALIDO: 'Informe um valor válido.',
  CLIENTE_JA_POSSUI_CLUBE: 'Este cliente já possui uma assinatura de clube ativa.',
  CLUBE_NAO_ENCONTRADO: 'Assinatura de clube não encontrada.',
  CATEGORIA_JA_EXISTE: 'Já existe uma categoria com este nome e tipo.',
  // Upload / validações gerais
  ARQUIVO_INVALIDO: 'Arquivo inválido. Envie uma imagem PNG, JPEG, WebP ou AVIF de até 4 MB.',
  DADOS_INVALIDOS: 'Confira os campos informados e tente novamente.',
  NAO_ENCONTRADO: 'Registro não encontrado.',
  OPERACAO_NAO_PERMITIDA: 'Operação não permitida.',
  EMAIL_NAO_CONFIGURADO: 'O envio de e-mails não está configurado neste ambiente.',
  USUARIO_INVALIDO: 'Sessão inválida. Entre novamente.',
  FATURA_NAO_ENCONTRADA: 'Fatura não encontrada.',
  ASSINATURA_NAO_ENCONTRADA: 'Assinatura não encontrada para este estabelecimento.',
  PAGAMENTO_INDISPONIVEL: 'O pagamento online está temporariamente indisponível. Tente novamente em instantes.',
  SLUG_EM_USO: 'Este link público já está em uso. Escolha outro.',
  CLIENTE_NAO_ENCONTRADO: 'Cliente não encontrado.',
  HORARIO_FORA_DA_AGENDA: 'Escolha um horário disponível na agenda.',
  DIA_SEM_FUNCIONAMENTO: 'O estabelecimento não funciona neste dia.',
  EMAIL_NAO_ENCONTRADO: 'Não encontramos agendamentos para este e-mail.',
  TAMANHO_EXCEDIDO: 'O arquivo excede o tamanho máximo permitido (4 MB).',
  REGISTRO_EM_USO: 'Este registro está em uso por outros dados e não pode ser excluído. Desative-o em vez de excluir.',
  URL_INVALIDA: 'Informe uma URL válida começando por http:// ou https://.',
  COR_INVALIDA: 'Informe uma cor hexadecimal válida (ex.: #5B2A4E).',
  HORARIO_JA_CADASTRADO: 'Já existe um registro para este dia/horário.',
  LIMITE_EXCEDIDO: 'Limite de itens atingido. Remova algum item antes de adicionar outro.',
  CAMPANHA_SEM_DESTINATARIOS: 'Nenhum cliente elegível com e-mail e aceite de marketing neste segmento.',
  PUBLICACAO_INCOMPLETA: 'Para publicar, cadastre horários de funcionamento, pelo menos um serviço ativo, um profissional ativo com turnos e serviços habilitados.',
  EMAIL_NAO_VERIFICADO: 'Confirme seu e-mail antes de publicar a página.',
};

const KNOWN_CODES = Object.keys(ERROR_MESSAGES).sort((a, b) => b.length - a.length);

export const OK_MESSAGES: Record<string, string> = {
  'servico-criado': 'Serviço cadastrado com sucesso.',
  'servico-atualizado': 'Serviço atualizado.',
  'servico-removido': 'Serviço removido.',
  'profissional-criado': 'Profissional cadastrado. Envie o convite para liberar o acesso.',
  'profissional-atualizado': 'Dados do profissional atualizados.',
  'profissional-removido': 'Profissional removido.',
  'convite-enviado': 'Convite enviado por e-mail.',
  'turno-adicionado': 'Turno adicionado à agenda do profissional.',
  'turno-removido': 'Turno removido.',
  'bloqueio-criado': 'Bloqueio adicionado à agenda.',
  'bloqueio-removido': 'Bloqueio removido.',
  'horario-adicionado': 'Horário de funcionamento adicionado.',
  'horario-removido': 'Horário de funcionamento removido.',
  'feriado-adicionado': 'Feriado adicionado.',
  'feriado-removido': 'Feriado removido.',
  'regras-atualizadas': 'Regras de agendamento atualizadas.',
  'config-atualizada': 'Configurações salvas.',
  'logo-atualizado': 'Logotipo atualizado.',
  'capa-atualizada': 'Imagem de capa atualizada.',
  'cores-atualizadas': 'Cores do estabelecimento atualizadas.',
  'forma-adicionada': 'Forma de pagamento adicionada.',
  'forma-atualizada': 'Forma de pagamento atualizada.',
  'forma-removida': 'Forma de pagamento removida.',
  'publicado': 'Estabelecimento publicado! Sua página pública já está no ar.',
  'despublicado': 'Estabelecimento despublicado.',
  'onboarding-concluido': 'Configuração concluída! Bom trabalho.',
  'agendamento-criado': 'Agendamento criado com sucesso.',
  'agendamento-concluido': 'Atendimento concluído e receita lançada no financeiro.',
  'agendamento-cancelado': 'Agendamento cancelado e horário liberado.',
  'agendamento-no-show': 'Ausência registrada.',
  'agendamento-remarcado': 'Agendamento remarcado.',
  'fila-adicionada': 'Cliente adicionado à fila.',
  'fila-atualizada': 'Fila atualizada.',
  'cliente-criado': 'Cliente cadastrado.',
  'cliente-atualizado': 'Dados do cliente atualizados.',
  'cliente-removido': 'Cliente removido.',
  'campanha-enviada': 'Campanha enviada.',
  'campanha-criada': 'Campanha salva como rascunho.',
  'campanha-removida': 'Rascunho de campanha removido.',
  'descadastrado': 'Descadastro confirmado. Você não receberá mais promoções por e-mail.',
  'produto-criado': 'Produto cadastrado.',
  'produto-atualizado': 'Produto atualizado.',
  'produto-removido': 'Produto removido do estoque.',
  'movimentacao-registrada': 'Movimentação registrada e estoque atualizado.',
  'plano-clube-criado': 'Plano do clube criado.',
  'plano-clube-atualizado': 'Plano do clube atualizado.',
  'plano-clube-removido': 'Plano do clube removido.',
  'assinante-criado': 'Assinante adicionado ao clube.',
  'assinatura-renovada': 'Mensalidade renovada e receita lançada.',
  'assinatura-cancelada': 'Assinatura do clube cancelada.',
  'lancamento-criado': 'Lançamento registrado.',
  'lancamento-removido': 'Lançamento removido.',
  'categoria-criada': 'Categoria criada.',
  'categoria-removida': 'Categoria removida.',
  'perfil-atualizado': 'Perfil atualizado.',
  'plano-alterado': 'Plano alterado. A nova condição vale para as próximas cobranças.',
  'plano-atualizado': 'Plano atualizado com sucesso.',
  'status-atualizado': 'Status das assinaturas atualizado.',
  'pagamento-confirmado': 'Pagamento confirmado! Sua assinatura está ativa.',
  'codigo-reenviado': 'Enviamos um novo código para o seu e-mail.',
  'email-verificado': 'E-mail verificado.',
  'conta-criada': 'Conta criada! Entre com seu e-mail e senha.',
  'convite-aceito': 'Convite aceito! Bem-vindo ao seu modo profissional.',
  'agendamento-confirmado': 'Presença confirmada! Até logo.',
  'cliente-cadastrado': 'Conta criada! Você já está conectado.',
  'senha-definida': 'Senha criada e acesso liberado.',
  'saiu': 'Você saiu da sua conta.',
};

export function okMessage(code: string | null | undefined, fallback?: string): string {
  if (!code) return '';
  return OK_MESSAGES[code] ?? fallback ?? '';
}

export function extractErrorCode(err: unknown): string {
  if (!err) return 'DADOS_INVALIDOS';
  const raw =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : '';
  for (const code of KNOWN_CODES) {
    if (raw.includes(code)) return code;
  }
  if (/already registered|already been registered|user already exists|email address.*registered|email.*already/i.test(raw)) {
    return 'EMAIL_JA_CADASTRADO';
  }
  if (/invalid login credentials/i.test(raw)) return 'SENHA_INVALIDA';
  if (/password should be at least/i.test(raw)) return 'SENHA_CURTA';
  if (/exclusion|conflicting key/i.test(raw)) return 'HORARIO_INDISPONIVEL';
  if (/violates foreign key/i.test(raw)) return 'REGISTRO_EM_USO';
  if (/row-level security|permission denied/i.test(raw)) return 'SEM_PERMISSAO';
  return 'DADOS_INVALIDOS';
}

export function errorMessage(code: string | null | undefined, fallback?: string): string {
  if (!code) return fallback ?? '';
  return ERROR_MESSAGES[code] ?? fallback ?? 'Não foi possível concluir a operação. Tente novamente.';
}

export class AppError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function noticeParams(searchParams: Record<string, string | string[] | undefined>): {
  error: string | null;
  ok: string | null;
} {
  const pick = (key: string) => {
    const v = searchParams[key];
    return typeof v === 'string' && v.length > 0 ? v : null;
  };
  return { error: pick('erro'), ok: pick('ok') };
}

/** Monta URL com query de aviso, preservando parâmetros existentes. */
export function withNotice(basePath: string, key: 'erro' | 'ok', value: string, extra?: Record<string, string | undefined | null>): string {
  const [path, query = ''] = basePath.split('?');
  const params = new URLSearchParams(query);
  params.delete('erro');
  params.delete('ok');
  params.set(key, value);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v === undefined || v === null || v === '') params.delete(k);
      else params.set(k, v);
    }
  }
  return `${path}?${params.toString()}`;
}

export function messageFromCode(code: string | null | undefined): string {
  return errorMessage(code);
}
