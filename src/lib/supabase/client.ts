import { createClient } from '@supabase/supabase-js';
import { Apontamento, Projeto } from '@/types/apontamento';
import { ConflitoArcis } from '@/types/arcis';
import { compressImage } from '@/lib/image-compression';

// Configuração do Supabase Client usando variáveis de ambiente do Next.js
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Função auxiliar para verificar se o Supabase foi devidamente configurado
export const isSupabaseConfigured = (): boolean => {
  if (process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true') {
    return false;
  }
  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
    supabaseUrl !== 'https://your-supabase-url.supabase.co' &&
    supabaseAnonKey !== 'your-anon-key'
  );
};

export const isForceMockMode = (): boolean => {
  return process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true' || !isSupabaseConfigured();
};

// Instância única do cliente Supabase (ou null se não configurado)
export const supabase = isSupabaseConfigured()
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

// Função utilitária para fazer upload de imagens diretamente para o bucket 'clashes' com otimização WebP
export const uploadImageToClashesBucket = async (fileOrDataUrl: File | string): Promise<string> => {
  if (!isSupabaseConfigured() || !supabase) {
    if (typeof fileOrDataUrl === 'string') {
      return fileOrDataUrl;
    }
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(fileOrDataUrl);
    });
  }

  let fileToUpload: File;

  if (typeof fileOrDataUrl === 'string') {
    if (fileOrDataUrl.startsWith('data:')) {
      const res = await fetch(fileOrDataUrl);
      const blob = await res.blob();
      fileToUpload = new File([blob], `clash_${Date.now()}.webp`, { type: blob.type || 'image/webp' });
    } else if (fileOrDataUrl.startsWith('http')) {
      return fileOrDataUrl;
    } else {
      throw new Error('Formato de imagem inválido.');
    }
  } else {
    fileToUpload = fileOrDataUrl;
  }

  // 1. Otimiza e converte automaticamente a imagem para WebP no cliente antes do upload
  const optimizedFile = await compressImage(fileToUpload, {
    maxWidth: 1920,
    maxHeight: 1920,
    quality: 0.82,
    format: 'image/webp',
  });

  // 2. Gera um nome único para o arquivo usando timestamp e extensão WebP
  const fileExt = optimizedFile.name.split('.').pop() || 'webp';
  const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
  const filePath = `uploads/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from('clashes')
    .upload(filePath, optimizedFile, {
      cacheControl: '31536000', // 1 ano de cache para economia de banda
      upsert: true,
      contentType: optimizedFile.type || 'image/webp',
    });

  if (uploadError) {
    console.error('Erro no upload para o Supabase Storage:', uploadError);
    throw new Error(`Falha no upload para o bucket 'clashes': ${uploadError.message}. Certifique-se de que o bucket 'clashes' foi criado e possui políticas de acesso público.`);
  }

  const { data: publicUrlData } = supabase.storage
    .from('clashes')
    .getPublicUrl(filePath);

  if (!publicUrlData || !publicUrlData.publicUrl) {
    throw new Error('Não foi possível obter a URL pública da imagem enviada.');
  }

  return publicUrlData.publicUrl;
};

// Mock data de Projetos com lista de pavimentos/níveis cadastrados
export const MOCK_PROJETOS: Projeto[] = [
  {
    id: 'proj-1',
    created_at: new Date(Date.now() - 3600000 * 24 * 30).toISOString(),
    nome: 'Hospital Central - Bloco A',
    descricao: 'Compatibilização de sistemas críticos hospitalares, estrutura e HVAC.',
    status: 'Ativo',
    pavimentos: [
      'Subsolo 2 (Garagem / Utilidades)',
      'Subsolo 1 (Gases Medicinais / Almoxarifado)',
      'Térreo (Recepção / Emergência)',
      '1º Pavimento (UTI Geral)',
      '2º Pavimento (Internação Cirúrgica)',
      '3º Pavimento (Centro Cirúrgico)',
      'Cobertura Técnica (Chillers / HVAC)',
    ],
  },
  {
    id: 'proj-2',
    created_at: new Date(Date.now() - 3600000 * 24 * 15).toISOString(),
    nome: 'Edifício Residencial Horizonte',
    descricao: 'Empreendimento residencial com 25 pavimentos e 2 subsolos de garagem.',
    status: 'Ativo',
    pavimentos: [
      'Subsolo 2',
      'Subsolo 1',
      'Térreo (Hall Social)',
      '1º Pavimento (Lazer / Piscina)',
      '2º ao 20º Pavimento Tipo',
      '21º Pavimento (Penthouse)',
      'Cobertura / Ático',
      'Reservatórios Superiores',
    ],
  },
  {
    id: 'proj-3',
    created_at: new Date(Date.now() - 3600000 * 24 * 60).toISOString(),
    nome: 'Centro Logístico Eixo Sul',
    descricao: 'Galpão industrial e pátio de manobras com cobertura metálica.',
    status: 'Inativo',
    pavimentos: [
      'Pátio de Manobras / Doca',
      'Galpão Principal - Ala Norte',
      'Galpão Principal - Ala Sul',
      'Bloco Administrativo (Mezanino)',
      'Subestação / Casa de Bombas',
    ],
  },
  {
    id: 'proj-4',
    created_at: new Date(Date.now() - 3600000 * 24 * 10).toISOString(),
    nome: 'Edifício Aurora 47',
    descricao: 'Empreendimento Residencial Contemporâneo - Compatibilização de projetos BIM e Relatório de Solução de Conflitos (RSC).',
    status: 'Ativo',
    pavimentos: [
      'Térreo',
      '1º PAV - Lazer e Vagas',
      '2º ao 14º Pavimento Tipo',
      '15º PAV - Penthouse',
      'Ático',
      'Cobertura',
      'Reservatório',
    ],
  },
];

// Mock data de Apontamentos com Múltiplas Imagens, Localização e Pavimento
export const MOCK_APONTAMENTOS: Apontamento[] = [
  {
    id: 'mock-1',
    created_at: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
    titulo: 'Interferência entre Duto de HVAC e Viga Estrutural V-302',
    descricao: 'Conflito físico crítico detectado no nível 3 (Eixo C-12). O duto principal de exaustão de diâmetro 600mm cruza diretamente a viga estrutural V-302 de altura 70cm.\n\nA colisão inviabiliza a montagem da tubulação sem a perfuração da viga ou alteração de cota de fundo de duto. Requer avaliação urgente quanto ao alinhamento do forro acústico hospitalar e impacto na vazão de ar calculada.',
    disciplina_origem: 'Climatização (HVAC)',
    disciplina_destino: 'Estrutura',
    status: 'Aberto',
    prioridade: 'Alta',
    tipo_conflito: 'Conflito Físico',
    pavimento: '3º Pavimento (Centro Cirúrgico)',
    localizacao: 'Corredor de Acesso UTI - Eixo C-12',
    solucao: 'DIRETRIZ DE ENGENHARIA:\n1. Alterar a rota do duto com desvio de 45° contornando o bordo esquerdo da viga pelo Eixo C-13.\n2. Caso a perda de carga não permita o desvio, executar furação circular de 350mm no centro neutro da viga conforme aprovação do calculista estrutural (ver detalhe no desenho de armação A-402).\n3. Rebaixar o forro acartonado em 12cm no trecho do corredor de circulação.',
    url_imagem: 'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?auto=format&fit=crop&w=800&q=80',
    url_imagem_solucao: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80',
    imagens_apontamento: [
      'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80',
    ],
    imagens_solucao: [
      'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?auto=format&fit=crop&w=800&q=80',
    ],
    projeto_id: 'proj-1',
    projetos: {
      nome: 'Hospital Central - Bloco A',
      pavimentos: [
        'Subsolo 2 (Garagem / Utilidades)',
        'Subsolo 1 (Gases Medicinais / Almoxarifado)',
        'Térreo (Recepção / Emergência)',
        '1º Pavimento (UTI Geral)',
        '2º Pavimento (Internação Cirúrgica)',
        '3º Pavimento (Centro Cirúrgico)',
        'Cobertura Técnica (Chillers / HVAC)',
      ],
    },
  },
  {
    id: 'mock-2',
    created_at: new Date(Date.now() - 3600000 * 24).toISOString(),
    titulo: 'Passagem de Tubulação Hidráulica na Alvenaria Estrutural',
    descricao: 'Necessidade de adequação de shaft hidráulico no pavimento tipo (3º ao 18º andar) para evitar rasgos horizontais e cortes desnecessários nos blocos de vedação estrutural.\n\nConforme NBR 15812, não são permitidos cortes horizontais superiores a 40cm na alvenaria de vedação armada.',
    disciplina_origem: 'Hidráulica',
    disciplina_destino: 'Arquitetura',
    status: 'Aberto',
    prioridade: 'Média',
    tipo_conflito: 'Inconsistência Normativa',
    pavimento: '2º ao 20º Pavimento Tipo',
    localizacao: 'Shaft Hidráulico Cozinha - Apto Final 01 e 02',
    solucao: 'Ajustar o projeto arquitetônico criando uma carenagem técnica em gesso acartonado (drywall hidráulico RU) de 15cm paralela à parede, permitindo a descida de todas as prumadas sanitárias e de água fria sem rasgos no bloco.',
    url_imagem: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    url_imagem_solucao: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
    imagens_apontamento: [
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80',
    ],
    imagens_solucao: [
      'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
    ],
    projeto_id: 'proj-2',
    projetos: {
      nome: 'Edifício Residencial Horizonte',
      pavimentos: [
        'Subsolo 2',
        'Subsolo 1',
        'Térreo (Hall Social)',
        '1º Pavimento (Lazer / Piscina)',
        '2º ao 20º Pavimento Tipo',
        '21º Pavimento (Penthouse)',
        'Cobertura / Ático',
        'Reservatórios Superiores',
      ],
    },
  },
  {
    id: 'mock-3',
    created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    titulo: 'Redimensionamento do Quadro Elétrico Geral (QGD) e Barramentos',
    descricao: 'Adequação dos disjuntores e chaves seccionadoras da subestação abrigada após a atualização da carga térmica da central de água gelada (chillers de 120 TR).\n\nA nova demanda elétrica exige dimensionamento para barramento trifásico blindado de 800A.',
    disciplina_origem: 'Elétrica',
    disciplina_destino: 'Elétrica',
    status: 'Resolvido',
    prioridade: 'Baixa',
    tipo_conflito: 'Concepção Técnica',
    pavimento: 'Cobertura Técnica (Chillers / HVAC)',
    localizacao: 'Sala de Painéis Elétricos QGD - Ala Leste',
    solucao: 'Redimensionado o disjuntor geral caixa moldada de 400A para 630A motorizado e atualizada a especificação do barramento de cobre para 80x10mm no projeto executivo de instalações elétricas industriais.',
    url_imagem: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
    url_imagem_solucao: null,
    imagens_apontamento: [
      'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    ],
    imagens_solucao: [],
    projeto_id: 'proj-1',
    projetos: {
      nome: 'Hospital Central - Bloco A',
      pavimentos: [
        'Subsolo 2 (Garagem / Utilidades)',
        'Subsolo 1 (Gases Medicinais / Almoxarifado)',
        'Térreo (Recepção / Emergência)',
        '1º Pavimento (UTI Geral)',
        '2º Pavimento (Internação Cirúrgica)',
        '3º Pavimento (Centro Cirúrgico)',
        'Cobertura Técnica (Chillers / HVAC)',
      ],
    },
  },
];

// Mock data de Conflitos RSC demonstrativos
export const MOCK_CONFLITOS_ARCIS: ConflitoArcis[] = [
  {
    id: 'arcis-mock-1',
    created_at: new Date(Date.now() - 3600000 * 24 * 60).toISOString(),
    projeto_id: 'proj-4',
    codigo_conflito: 1,
    status_arcis: 'Aguardando Solução',
    prioridade: 'Normal',
    tipo_conflito: 'Conflito Normativo',
    disciplina_principal: 'ARQUITETURA LEGAL',
    disciplinas_envolvidas: ['INCÊNDIO'],
    edificacao: 'TORRE',
    pavimentos: ['ÁTICO', 'TÉRREO'],
    local_edificacao: null,
    localizacao: 'ÁTRIO',
    descricao:
      'IT 08, ITEM 5.11.1.1 – A DESCARGA, PARTE DA SAÍDA DE EMERGÊNCIA DE UMA EDIFICAÇÃO, QUE FICA ENTRE A ESCADA E A VIA PÚBLICA OU ÁREA EXTERNA EM COMUNICAÇÃO COM A VIA PÚBLICA, DEVE SER FEITA POR MEIO DE ÁTRIO ENCLAUSURADO.\n\nDESSA FORMA, O AMBIENTE DE DESCARGA DEVERÁ SER COMPARTIMENTADO EM RELAÇÃO AO ESTACIONAMENTO, POR MEIO DE ELEMENTOS CONSTRUTIVOS COM RESISTÊNCIA AO FOGO COMPATÍVEL COM A EXIGIDA PARA A ESCADA, CONFORME PREVISTO NA IT 08 E IT 06.\n\nNOS ACESSOS ENTRE O ÁTRIO DE DESCARGA E OS COMPARTIMENTOS ADJACENTES, DEVERÃO SER PREVISTAS PORTAS CORTA-FOGO COM RESISTÊNCIA MÍNIMA DE 60 MINUTOS, CONFORME ITEM 5.11.1.2, ALÍNEA "C", DA IT 08.\n\nPARA ATENDIMENTO A ESSE REQUISITO, AS PORTAS DE COMUNICAÇÃO COM O ESTACIONAMENTO DEVERÃO SER ESPECIFICADAS COMO PCF-60.\nA JANELA PRESENTE NO BANHEIRO DA GUARITA DEVERÁ RETIRADA OU A PORTA DO BANHEIRO DEVERÁ SER PCF-60.\n\nOS ELEMENTOS DE FECHAMENTO ADOTADOS DEVERÃO GARANTIR O TEMPO REQUERIDO DE RESISTÊNCIA AO FOGO E A ADEQUADA COMPARTIMENTAÇÃO DA DESCARGA, CONFORME LEGISLAÇÃO VIGENTE DO CBMMG.',
    solucao: null,
    url_imagem: 'https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?auto=format&fit=crop&w=800&q=80',
    imagens: ['https://images.unsplash.com/photo-1541888946425-d0fbb186a5b3?auto=format&fit=crop&w=800&q=80'],
    data_criacao_arcis: '2026-06-22',
    data_ultima_alteracao: '2026-06-22',
    numero_relatorio: 'RSC_AURORA_47',
    projetos: {
      nome: 'Edifício Aurora 47',
      pavimentos: [
        'Térreo',
        '1º PAV - Lazer e Vagas',
        '2º ao 14º Pavimento Tipo',
        '15º PAV - Penthouse',
        'Ático',
        'Cobertura',
        'Reservatório',
      ],
    },
  },
  {
    id: 'arcis-mock-2',
    created_at: new Date(Date.now() - 3600000 * 24 * 60).toISOString(),
    projeto_id: 'proj-4',
    codigo_conflito: 2,
    status_arcis: 'Aguardando Solução',
    prioridade: 'Normal',
    tipo_conflito: 'Conflito Normativo',
    disciplina_principal: 'ARQUITETURA LEGAL',
    disciplinas_envolvidas: ['INCÊNDIO'],
    edificacao: 'TORRE',
    pavimentos: ['1º PAV - LAZER E VAGAS', 'TÉRREO'],
    local_edificacao: 'ESCADA EMERGÊNCIA',
    localizacao: 'ESCADA DE EMERGÊNCIA',
    descricao:
      'CONFORME O DIMENSIONAMENTO DAS SAÍDAS DE EMERGÊNCIA, VERIFICOU-SE A NECESSIDADE DE QUE AS PORTAS DA ESCADA DE EMERGÊNCIA NO TÉRREO E NO 1º PAVIMENTO APRESENTEM LARGURA MÍNIMA DE ABERTURA DE 1,00 M, EM ATENDIMENTO À CAPACIDADE DE ESCOAMENTO CALCULADA.',
    solucao: null,
    url_imagem: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    imagens: ['https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'],
    data_criacao_arcis: '2026-06-22',
    data_ultima_alteracao: '2026-06-22',
    numero_relatorio: 'RSC_AURORA_47',
    projetos: {
      nome: 'Edifício Aurora 47',
      pavimentos: [
        'Térreo',
        '1º PAV - Lazer e Vagas',
        '2º ao 14º Pavimento Tipo',
        '15º PAV - Penthouse',
        'Ático',
        'Cobertura',
        'Reservatório',
      ],
    },
  },
  {
    id: 'arcis-mock-3',
    created_at: new Date(Date.now() - 3600000 * 24 * 60).toISOString(),
    projeto_id: 'proj-4',
    codigo_conflito: 3,
    status_arcis: 'Aguardando Solução',
    prioridade: 'Normal',
    tipo_conflito: 'Conflito Normativo',
    disciplina_principal: 'ARQUITETURA LEGAL',
    disciplinas_envolvidas: ['INCÊNDIO'],
    edificacao: 'TORRE',
    pavimentos: [
      '10º, 12º E 14º PAV - TIPO',
      '15º PAV - PENTHOUSE',
      '1º PAV - LAZER E VAGAS',
      '2º PAV - TIPO',
      '3º, 5º E 7º PAV - TIPO',
      '4º, 6º E 8º PAV - TIPO',
      '9º, 11º E 13º PAV - TIPO',
      'ÁTICO',
      'COBERTURA',
      'RESERVATÓRIO',
      'TÉRREO',
    ],
    local_edificacao: 'ESCADA EMERGÊNCIA',
    localizacao: 'ESCADA DE EMERGÊNCIA',
    descricao:
      'DE ACORDO COM A IT 08, ITEM 5.7.1.1, ALÍNEA "D", TODAS AS ESCADAS E RAMPAS DEVEM SER DOTADAS DE CORRIMÃOS EM TODOS OS LADOS.\n\nENTRETANTO, NAS ESCADAS DA EDIFICAÇÃO NÃO FORAM PREVISTOS CORRIMÃOS, DEVENDO O PROJETO SER ADEQUADO PARA ATENDIMENTO A ESSA EXIGÊNCIA NORMATIVA.',
    solucao: null,
    url_imagem: 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80',
    imagens: ['https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=800&q=80'],
    data_criacao_arcis: '2026-06-22',
    data_ultima_alteracao: '2026-06-22',
    numero_relatorio: 'RSC_AURORA_47',
    projetos: {
      nome: 'Edifício Aurora 47',
      pavimentos: [
        'Térreo',
        '1º PAV - Lazer e Vagas',
        '2º ao 14º Pavimento Tipo',
        '15º PAV - Penthouse',
        'Ático',
        'Cobertura',
        'Reservatório',
      ],
    },
  },
  {
    id: 'arcis-mock-4',
    created_at: new Date(Date.now() - 3600000 * 24 * 59).toISOString(),
    projeto_id: 'proj-4',
    codigo_conflito: 4,
    status_arcis: 'Aguardando Solução',
    prioridade: 'Normal',
    tipo_conflito: 'Análise Crítica Inicial',
    disciplina_principal: 'ARQUITETURA LEGAL',
    disciplinas_envolvidas: ['INCÊNDIO'],
    edificacao: 'TORRE',
    pavimentos: ['TORRE / FACHADA'],
    local_edificacao: null,
    localizacao: 'FACHADA',
    descricao:
      'CASO HAVER ALTERAÇÃO NA FACHADA E A CHEGADA DO ESTRUTURAL, VERIFICAR SE SERÁ RESPEITADO OS COMPRIMENTOS MÍNIMOS PARA A COMPARTIMENTAÇÃO VERTICAL DO EMPREENDIMENTO.\n\nOS QUAIS PODERÃO SER POR MEIO DE UM PEITORIL DE 120 CM, UM PROLONGAMENTO DE 90 CM OU PELO SOMATÓRIO DESSE PEITORIL E DO PROLONGAMENTO DANDO 120 CM.',
    solucao: null,
    url_imagem: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
    imagens: ['https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80'],
    data_criacao_arcis: '2026-06-23',
    data_ultima_alteracao: '2026-06-23',
    numero_relatorio: 'RSC_AURORA_47',
    projetos: {
      nome: 'Edifício Aurora 47',
      pavimentos: [
        'Térreo',
        '1º PAV - Lazer e Vagas',
        '2º ao 14º Pavimento Tipo',
        '15º PAV - Penthouse',
        'Ático',
        'Cobertura',
        'Reservatório',
      ],
    },
  },
  {
    id: 'arcis-mock-5',
    created_at: new Date(Date.now() - 3600000 * 24 * 40).toISOString(),
    projeto_id: 'proj-1',
    codigo_conflito: 5,
    status_arcis: 'Solução Proposta por Projetista',
    prioridade: 'Alta',
    tipo_conflito: 'Conflito Normativo',
    disciplina_principal: 'CLIMATIZAÇÃO (HVAC)',
    disciplinas_envolvidas: ['ESTRUTURA', 'INCÊNDIO'],
    edificacao: 'BLOCO HOSPITALAR',
    pavimentos: ['3º Pavimento (Centro Cirúrgico)'],
    local_edificacao: 'CENTRO CIRÚRGICO',
    localizacao: 'CORREDOR UTI - EIXO C-12',
    descricao:
      'CONFORME NBR 7256 E IT 08 DO CORPO DE BOMBEIROS, OS DUTOS DE CLIMATIZAÇÃO QUE CRUZAM A COMPARTIMENTAÇÃO CORTA-FOGO DO CENTRO CIRÚRGICO DEVEM RECEBER REGISTROS CORTA-FOGO (DAMPERS) COM ATUAÇÃO POR FUSÍVEL TÉRMICO E SENSOR DE FUMAÇA.',
    solucao:
      'Prever instalação de registro corta-fogo RF-90 com selagem intumescente na passagem da parede e integração com a central de alarme de incêndio.',
    url_imagem: 'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80',
    imagens: ['https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=800&q=80'],
    data_criacao_arcis: '2026-07-10',
    data_ultima_alteracao: '2026-07-12',
    numero_relatorio: 'RSC_HOSPITAL_CENTRAL',
    projetos: {
      nome: 'Hospital Central - Bloco A',
      pavimentos: [
        'Subsolo 2 (Garagem / Utilidades)',
        'Subsolo 1 (Gases Medicinais / Almoxarifado)',
        'Térreo (Recepção / Emergência)',
        '1º Pavimento (UTI Geral)',
        '2º Pavimento (Internação Cirúrgica)',
        '3º Pavimento (Centro Cirúrgico)',
        'Cobertura Técnica (Chillers / HVAC)',
      ],
    },
  },
  {
    id: 'arcis-mock-6',
    created_at: new Date(Date.now() - 3600000 * 24 * 25).toISOString(),
    projeto_id: 'proj-2',
    codigo_conflito: 6,
    status_arcis: 'Solução Aguardando Aprovação',
    prioridade: 'Normal',
    tipo_conflito: 'Interferência Geométrica',
    disciplina_principal: 'HIDRÁULICA',
    disciplinas_envolvidas: ['ARQUITETURA'],
    edificacao: 'TORRE RESIDENCIAL',
    pavimentos: ['2º ao 20º Pavimento Tipo'],
    local_edificacao: 'SHAFT HIDRÁULICO',
    localizacao: 'SHAFT HIDRÁULICO COZINHA',
    descricao:
      'INTERFERÊNCIA ENTRE A PASSAGEM DA PRUMADA DE ESGOTO E A VIGA DE BORDA DO SHAFT. NECESSIDADE DE CRIAÇÃO DE CARENAGEM EM DRYWALL RU PARA NÃO ROMPER OS BLOCOS ESTRUTURAIS.',
    solucao:
      'Ajustado detalhe em arquitetura com fechamento técnico de 15cm permitindo o desvio da prumada sem interferência na alvenaria armada.',
    url_imagem: null,
    data_criacao_arcis: '2026-07-15',
    data_ultima_alteracao: '2026-07-18',
    numero_relatorio: 'RSC_RESIDENCIAL_HORIZONTE',
    projetos: {
      nome: 'Edifício Residencial Horizonte',
      pavimentos: [
        'Subsolo 2',
        'Subsolo 1',
        'Térreo (Hall Social)',
        '1º Pavimento (Lazer / Piscina)',
        '2º ao 20º Pavimento Tipo',
        '21º Pavimento (Penthouse)',
        'Cobertura / Ático',
        'Reservatórios Superiores',
      ],
    },
  },
];

