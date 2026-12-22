import {
  Obra,
  Disciplina,
  Subdisciplina,
  Fornecedor,
  ItemOrcamento,
  Contrato,
  Medicao,
} from '@/types/orcamento';
import {
  MOCK_OBRAS,
  MOCK_DISCIPLINAS,
  MOCK_SUBDISCIPLINAS,
  MOCK_FORNECEDORES,
  MOCK_ORCAMENTOS,
  MOCK_CONTRATOS,
  MOCK_MEDICOES,
} from '@/lib/orcamento-mock-data';

/**
 * Cenário de teste da apropriação (rateio), obra Altamira (ALT):
 * - Orçamento base aberto em INSTALAÇÕES › Elétrica, Hidrossanitário, Gás e SPDA.
 * - Um único contrato (CT-RATEIO-01) rateado entre essas quatro linhas, mais uma
 *   parcela de Prevenção Incêndio, que não estava no orçamento: virou linha "Não orçado" (base R$ 0).
 * - Três aditivos: um rateado proporcionalmente (divisão congelada na data dele), um direcionado ao SPDA e um direcionado a
 *   Automação, subdisciplina nova que também virou linha "Não orçado".
 * - Três medições: duas sem parcela (rateadas pelo peso) e uma lançada diretamente em Elétrica.
 */
const DISC_INSTALACOES = 'INSTALAÇÕES';

const DEMO_DISCIPLINAS: Disciplina[] = [
  { id: 'DIS_DEMO_INST', disciplina: DISC_INSTALACOES, codigo: 'INST' },
];

const DEMO_SUBDISCIPLINAS: Subdisciplina[] = [
  ['ELÉTRICA', 'INST_ELE'],
  ['HIDROSSANITÁRIO', 'INST_HID'],
  ['GÁS', 'INST_GAS'],
  ['SPDA', 'INST_SPDA'],
  ['PREVENÇÃO INCÊNDIO', 'INST_PCI'],
  ['AUTOMAÇÃO', 'INST_AUT'],
].map(([sub, cod], i) => ({
  id: `SUB_DEMO_INST_${i + 1}`,
  disciplina: DISC_INSTALACOES,
  cod_disciplina: 'INST',
  subdisciplina: sub,
  cod_subdisciplina: cod,
}));

const DEMO_FORNECEDORES: Fornecedor[] = [
  { id: 'FOR_DEMO_INST', id_sienge: null, fornecedor: 'INSTALA PROJETOS (DEMO)', tipo: DISC_INSTALACOES },
];

const linhaOrcamento = (
  id: string,
  subdisciplina: string,
  base: number,
  origem: ItemOrcamento['origem'] = 'orcado'
): ItemOrcamento => ({
  id,
  obra: 'ALT',
  nome_obra: 'Altamira',
  disciplina: DISC_INSTALACOES,
  subdisciplina,
  orcamento_base: base,
  valor_contratado: 0,
  saldo_a_contratar: base,
  valor_medido: 0,
  saldo_medicao: 0,
  categoria: 'Projeto',
  status: 'A contratar',
  origem,
  justificativa_tendencia: origem === 'nao_orcado' ? 'Item não orçado, criado a partir do contrato CT-RATEIO-01' : null,
});

const DEMO_ORCAMENTOS: ItemOrcamento[] = [
  linhaOrcamento('ORC_DEMO_INST_ELE', 'ELÉTRICA', 60000),
  linhaOrcamento('ORC_DEMO_INST_HID', 'HIDROSSANITÁRIO', 45000),
  linhaOrcamento('ORC_DEMO_INST_GAS', 'GÁS', 15000),
  linhaOrcamento('ORC_DEMO_INST_SPDA', 'SPDA', 10000),
  linhaOrcamento('ORC_DEMO_INST_PCI', 'PREVENÇÃO INCÊNDIO', 0, 'nao_orcado'),
  linhaOrcamento('ORC_DEMO_INST_AUT', 'AUTOMAÇÃO', 0, 'nao_orcado'),
];

const DEMO_CONTRATOS: Contrato[] = [
  {
    id: 'CT-RATEIO-01',
    num_sienge: '9001',
    empresa: 'INSTALA PROJETOS (DEMO)',
    obra: 'ALT',
    disciplina: DISC_INSTALACOES,
    subdisciplina: DISC_INSTALACOES,
    valor_contrato: 133000,
    valor_original: 120000,
    valor_aditivos: 13000,
    aditivos: [
      {
        id: 'ADT_DEMO_1',
        contrato_id: 'CT-RATEIO-01',
        numero: 1,
        data: '2026-08-10',
        tipo: 'Valor',
        valor: 6000,
        descricao: 'Revisão de compatibilização (rateado proporcionalmente)',
        // Divisão congelada na data do aditivo, pelas parcelas que existiam então (Automação ainda não existia)
        distribuicao: [
          { disciplina: DISC_INSTALACOES, subdisciplina: 'ELÉTRICA', valor: 2500 },
          { disciplina: DISC_INSTALACOES, subdisciplina: 'HIDROSSANITÁRIO', valor: 2000 },
          { disciplina: DISC_INSTALACOES, subdisciplina: 'GÁS', valor: 600 },
          { disciplina: DISC_INSTALACOES, subdisciplina: 'SPDA', valor: 400 },
          { disciplina: DISC_INSTALACOES, subdisciplina: 'PREVENÇÃO INCÊNDIO', valor: 500 },
        ],
      },
      {
        id: 'ADT_DEMO_2',
        contrato_id: 'CT-RATEIO-01',
        numero: 2,
        data: '2026-09-15',
        tipo: 'Valor',
        valor: 4000,
        descricao: 'Ampliação do SPDA para a torre B',
        apropriacao: { disciplina: DISC_INSTALACOES, subdisciplina: 'SPDA' },
      },
      {
        id: 'ADT_DEMO_3',
        contrato_id: 'CT-RATEIO-01',
        numero: 3,
        data: '2026-10-20',
        tipo: 'Valor',
        valor: 3000,
        descricao: 'Inclusão de projeto de automação predial (não orçado)',
        apropriacao: { disciplina: DISC_INSTALACOES, subdisciplina: 'AUTOMAÇÃO' },
      },
    ],
    apropriacoes: [
      { disciplina: DISC_INSTALACOES, subdisciplina: 'ELÉTRICA', valor: 50000 },
      { disciplina: DISC_INSTALACOES, subdisciplina: 'HIDROSSANITÁRIO', valor: 40000 },
      { disciplina: DISC_INSTALACOES, subdisciplina: 'GÁS', valor: 12000 },
      { disciplina: DISC_INSTALACOES, subdisciplina: 'SPDA', valor: 8000 },
      { disciplina: DISC_INSTALACOES, subdisciplina: 'PREVENÇÃO INCÊNDIO', valor: 10000 },
      // Parcela criada pelo aditivo direcionado nº 3 (valor original zero)
      { disciplina: DISC_INSTALACOES, subdisciplina: 'AUTOMAÇÃO', valor: 0 },
    ],
    valor_medido: 0,
    saldo_a_medir: 133000,
    percentual_medido: 0,
    categoria: 'Projeto',
    status: 'Ativo',
    distrato: null,
  },
];

const medicaoDemo = (
  id: string,
  etapa: string,
  percentual: number,
  valor: number,
  data: string,
  status: Medicao['status'],
  subdisciplina?: string
): Medicao => ({
  id,
  contrato_id: 'CT-RATEIO-01',
  empresa: 'INSTALA PROJETOS (DEMO)',
  obra: 'ALT',
  etapa,
  percentual,
  data_prevista: data,
  data_medicao: status === 'A Medir' ? null : data,
  data_referencia: data,
  mes_competencia: `${data.slice(2, 4)}/${data.slice(5, 7)}`,
  valor_medicao: valor,
  status,
  nf: status === 'A Medir' ? null : 'NF-DEMO',
  data_pagamento: status === 'Pago' ? data : null,
  apropriacao: subdisciplina ? { disciplina: DISC_INSTALACOES, subdisciplina } : null,
});

const DEMO_MEDICOES: Medicao[] = [
  medicaoDemo('MED_DEMO_INST_1', 'Estudo preliminar', 0.3, 37800, '2026-06-15', 'Pago'),
  // 48% da parcela de Elétrica (vigente R$ 52.500), lançada só nela
  medicaoDemo('MED_DEMO_INST_2', 'Anteprojeto elétrico', 0.48, 25200, '2026-11-20', 'Medido', 'ELÉTRICA'),
  medicaoDemo('MED_DEMO_INST_3', 'Executivo', 0.5, 63000, '2027-03-15', 'A Medir'),
];

export interface OrcamentoMockDataset {
  obras: Obra[];
  disciplinas: Disciplina[];
  subdisciplinas: Subdisciplina[];
  fornecedores: Fornecedor[];
  orcamentos: ItemOrcamento[];
  contratos: Contrato[];
  medicoes: Medicao[];
}

/**
 * Conjunto completo de dados do modo mock (cópia nova a cada chamada)
 */
export function buildOrcamentoMockDataset(): OrcamentoMockDataset {
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
  return clone({
    obras: MOCK_OBRAS,
    disciplinas: [...MOCK_DISCIPLINAS, ...DEMO_DISCIPLINAS],
    subdisciplinas: [...MOCK_SUBDISCIPLINAS, ...DEMO_SUBDISCIPLINAS],
    fornecedores: [...MOCK_FORNECEDORES, ...DEMO_FORNECEDORES],
    orcamentos: [...MOCK_ORCAMENTOS, ...DEMO_ORCAMENTOS],
    contratos: [...MOCK_CONTRATOS, ...DEMO_CONTRATOS],
    medicoes: [...MOCK_MEDICOES, ...DEMO_MEDICOES],
  });
}
