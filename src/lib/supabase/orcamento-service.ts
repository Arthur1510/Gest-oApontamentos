import { supabase, isSupabaseConfigured } from './client';
import {
  Contrato,
  Medicao,
  ItemOrcamento,
  Obra,
  Fornecedor,
  Disciplina,
  Subdisciplina,
  StatusObra,
} from '@/types/orcamento';

// Cache para detecção de colunas estendidas no Postgres (status, aditivos, distrato, valores calculados)
let hasExtendedContratoCols: boolean | null = null;
let hasExtendedObraCols: boolean | null = null;
let hasExtendedOrcamentoCols: boolean | null = null;
// Coluna `apropriacoes` é gravada à parte: se faltar no banco, não derruba aditivos/distrato
let hasApropriacoesCol: boolean | null = null;
// Coluna `apropriacao` da medição, também gravada à parte
let hasMedicaoApropriacaoCol: boolean | null = null;
// Coluna `distribuicao` da medição (rateio congelado), também gravada à parte
let hasMedicaoDistribuicaoCol: boolean | null = null;
// Coluna `origem` do orçamento (linha orçada / não orçada), também gravada à parte
let hasOrigemCol: boolean | null = null;

async function saveOrigemOrcamento(item: ItemOrcamento): Promise<void> {
  if (!supabase || hasOrigemCol === false) return;
  const { error } = await supabase
    .from('orcamentos_base')
    .update({ origem: item.origem || 'orcado' })
    .eq('id', String(item.id).trim());
  if (!error) {
    hasOrigemCol = true;
  } else if (isColunaAusente(error)) {
    hasOrigemCol = false;
    if (item.origem === 'nao_orcado') {
      console.warn(
        `Linha ${item.id}: coluna "origem" ausente em orcamentos_base. Rode a migração do schema.sql para persistir a marca de não orçado.`
      );
    }
  } else {
    console.error('Erro ao salvar origem do item de orçamento no Supabase:', error.message);
  }
}

function isColunaAusente(error: { message: string; code?: string }): boolean {
  return (
    error.message.includes('does not exist') ||
    error.message.includes('Could not find') ||
    error.code === '42703' ||
    error.code === 'PGRST204'
  );
}

/**
 * Modo mock do módulo de orçamentos (npm run dev:mock): dados locais de teste,
 * sem leitura nem escrita no Supabase.
 */
export function isOrcamentoMockMode(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true';
}

/**
 * Verifica se o Supabase está configurado e disponível (sempre falso no modo mock)
 */
export function isSupabaseReady(): boolean {
  if (isOrcamentoMockMode()) return false;
  return isSupabaseConfigured() && supabase !== null;
}

/**
 * Grava as apropriações (rateio) do contrato numa chamada separada.
 * Se a coluna ainda não existir no banco, apenas avisa e segue sem afetar o restante do contrato.
 */
async function saveApropriacoesContrato(contrato: Contrato): Promise<void> {
  if (!supabase || hasApropriacoesCol === false) {
    if (hasApropriacoesCol === false && (contrato.apropriacoes || []).length > 0) {
      console.warn(
        `Contrato ${contrato.id}: coluna "apropriacoes" ausente em contratos_obras. Rode a migração do schema.sql para persistir o rateio.`
      );
    }
    return;
  }
  const { error } = await supabase
    .from('contratos_obras')
    .update({ apropriacoes: contrato.apropriacoes || [] })
    .eq('id', contrato.id);
  if (!error) {
    hasApropriacoesCol = true;
    return;
  }
  if (
    error.message.includes('does not exist') ||
    error.message.includes('Could not find') ||
    error.code === '42703' ||
    error.code === 'PGRST204'
  ) {
    hasApropriacoesCol = false;
    if ((contrato.apropriacoes || []).length > 0) {
      console.warn(
        `Contrato ${contrato.id}: coluna "apropriacoes" ausente em contratos_obras. Rode a migração do schema.sql para persistir o rateio.`
      );
    }
  } else {
    console.error('Erro ao salvar apropriações do contrato no Supabase:', error.message);
  }
}

/**
 * Busca todos os dados do módulo de orçamentos diretamente do Supabase
 */
export async function fetchOrcamentoDataFromSupabase(): Promise<{
  obras: Obra[];
  fornecedores: Fornecedor[];
  orcamentos: ItemOrcamento[];
  contratos: Contrato[];
  medicoes: Medicao[];
  disciplinas: Disciplina[];
  subdisciplinas: Subdisciplina[];
} | null> {
  if (!isSupabaseReady() || !supabase) return null;

  try {
    const [obrasRes, fornRes, orcRes, ctRes, medRes, discRes, subdiscRes] = await Promise.all([
      supabase.from('obras_cad').select('*').order('codigo'),
      supabase.from('fornecedores_cad').select('*').order('fornecedor'),
      supabase.from('orcamentos_base').select('*').order('id'),
      supabase.from('contratos_obras').select('*').order('id'),
      supabase.from('medicoes_contratos').select('*').order('data_prevista', { ascending: true }),
      supabase.from('disciplinas_cad').select('*').order('disciplina'),
      supabase.from('subdisciplinas_cad').select('*').order('subdisciplina'),
    ]);

    if (obrasRes.error) console.warn('Aviso ao carregar obras_cad do Supabase:', obrasRes.error.message);
    if (fornRes.error) console.warn('Aviso ao carregar fornecedores_cad do Supabase:', fornRes.error.message);
    if (orcRes.error) console.warn('Aviso ao carregar orcamentos_base do Supabase:', orcRes.error.message);
    if (ctRes.error) console.warn('Aviso ao carregar contratos_obras do Supabase:', ctRes.error.message);
    if (medRes.error) console.warn('Aviso ao carregar medicoes_contratos do Supabase:', medRes.error.message);

    const obras: Obra[] = (obrasRes.data || []).map((o: any) => ({
      id: o.id,
      codigo: o.codigo,
      nome: o.nome,
      cc: o.cc || '',
      endereco: o.endereco || null,
      status: (o.status as StatusObra) || 'Ativa',
    }));

    const fornecedores: Fornecedor[] = (fornRes.data || []).map((f: any) => ({
      id: f.id,
      id_sienge: f.id_sienge || '',
      fornecedor: f.fornecedor,
      tipo: f.tipo || '',
    }));

    const orcamentos: ItemOrcamento[] = (orcRes.data || []).map((orc: any) => ({
      id: orc.id,
      obra: orc.obra,
      nome_obra: orc.nome_obra || orc.obra,
      disciplina: orc.disciplina,
      subdisciplina: orc.subdisciplina,
      orcamento_base: Number(orc.orcamento_base) || 0,
      valor_contratado: Number(orc.valor_contratado) || 0,
      saldo_a_contratar: orc.saldo_a_contratar !== undefined && orc.saldo_a_contratar !== null
        ? Number(orc.saldo_a_contratar)
        : Number(orc.orcamento_base) || 0,
      valor_tendencia: orc.valor_tendencia !== undefined && orc.valor_tendencia !== null
        ? Number(orc.valor_tendencia)
        : null,
      justificativa_tendencia: orc.justificativa_tendencia || null,
      valor_medido: Number(orc.valor_medido) || 0,
      saldo_medicao: Number(orc.saldo_medicao) || 0,
      categoria: orc.categoria || 'Projeto',
      status: orc.status || 'A contratar',
      // undefined = coluna ainda não existe no banco (o app mantém o valor do cache local)
      origem: orc.origem === undefined ? undefined : orc.origem === 'nao_orcado' ? 'nao_orcado' : 'orcado',
    }));

    const contratos: Contrato[] = (ctRes.data || []).map((c: any) => ({
      id: c.id,
      num_sienge: c.num_sienge || '',
      empresa: c.empresa,
      obra: c.obra,
      disciplina: c.disciplina,
      subdisciplina: c.subdisciplina,
      valor_contrato: Number(c.valor_contrato) || 0,
      valor_original: c.valor_original !== undefined && c.valor_original !== null ? Number(c.valor_original) : Number(c.valor_contrato) || 0,
      valor_aditivos: Number(c.valor_aditivos) || 0,
      aditivos: Array.isArray(c.aditivos) ? c.aditivos : [],
      apropriacoes: Array.isArray(c.apropriacoes) ? c.apropriacoes : [],
      valor_medido: 0,
      saldo_a_medir: Number(c.valor_contrato) || 0,
      percentual_medido: 0,
      categoria: c.categoria || 'Projeto',
      status: c.status || 'Ativo',
      distrato: c.distrato || null,
    }));

    const medicoes: Medicao[] = (medRes.data || []).map((m: any) => ({
      id: m.id,
      contrato_id: m.contrato_id,
      empresa: m.empresa,
      obra: m.obra,
      etapa: m.etapa,
      percentual: Number(m.percentual) || 0,
      data_prevista: m.data_prevista || null,
      data_medicao: m.data_medicao || null,
      data_referencia: m.data_referencia || null,
      mes_competencia: m.mes_competencia || '',
      valor_medicao: Number(m.valor_medicao) || 0,
      status: m.status || 'A Medir',
      nf: m.nf || null,
      data_pagamento: m.data_pagamento || null,
      // undefined = coluna ainda não existe no banco (o app mantém o valor do cache local)
      apropriacao: m.apropriacao === undefined ? undefined : m.apropriacao || null,
      distribuicao: m.distribuicao === undefined ? undefined : m.distribuicao || null,
    }));

    // Reconciliação automática: garante que qualquer Obra presente em orcamentos_base,
    // contratos_obras ou medicoes_contratos exista na lista de obras (e seja persistida em obras_cad),
    // permitindo visualizá-la nos filtros/cadastros e excluí-la pela plataforma.
    const obrasMapByKey = new Map<string, Obra>();
    obras.forEach((o) => {
      if (o.codigo) obrasMapByKey.set(o.codigo.trim().toUpperCase(), o);
      if (o.nome) obrasMapByKey.set(o.nome.trim().toUpperCase(), o);
    });

    const orphanObrasToSave: Obra[] = [];
    const registerOrphanObra = (rawCode?: string | null, rawName?: string | null) => {
      const code = (rawCode || '').trim();
      if (!code) return;
      const key = code.toUpperCase();
      if (!obrasMapByKey.has(key)) {
        const nomeObra = (rawName || '').trim() || code;
        const novaObra: Obra = {
          id: `OBR_DB_${key.replace(/[^A-Z0-9]/g, '_')}`,
          codigo: code.toUpperCase(),
          nome: nomeObra,
          cc: '',
          endereco: null,
          status: 'Ativa',
        };
        obras.push(novaObra);
        obrasMapByKey.set(key, novaObra);
        obrasMapByKey.set(nomeObra.toUpperCase(), novaObra);
        orphanObrasToSave.push(novaObra);
      }
    };

    orcamentos.forEach((o) => registerOrphanObra(o.obra, o.nome_obra));
    contratos.forEach((c) => registerOrphanObra(c.obra, c.obra));
    medicoes.forEach((m) => registerOrphanObra(m.obra, m.obra));

    if (orphanObrasToSave.length > 0) {
      orphanObrasToSave.forEach((ob) => {
        saveObraSupabase(ob).catch((e) =>
          console.warn('Aviso ao registrar obra órfã em obras_cad:', e)
        );
      });
    }

    // Reconciliação automática de Fornecedores presentes em contratos ou medições
    const fornSet = new Set<string>(
      fornecedores.map((f) => (f.fornecedor || '').trim().toUpperCase())
    );
    let maxFornIdx = fornecedores.length;
    const registerOrphanFornecedor = (rawEmpresa?: string | null) => {
      const emp = (rawEmpresa || '').trim();
      if (!emp) return;
      const key = emp.toUpperCase();
      if (!fornSet.has(key)) {
        maxFornIdx++;
        const novoForn: Fornecedor = {
          id: `FOR_DB_${String(maxFornIdx).padStart(3, '0')}`,
          id_sienge: '',
          fornecedor: emp.toUpperCase(),
          tipo: 'PROJETOS / GERAL',
        };
        fornecedores.push(novoForn);
        fornSet.add(key);
        saveFornecedorSupabase(novoForn).catch((e) =>
          console.warn('Aviso ao registrar fornecedor órfão em fornecedores_cad:', e)
        );
      }
    };

    contratos.forEach((c) => registerOrphanFornecedor(c.empresa));
    medicoes.forEach((m) => registerOrphanFornecedor(m.empresa));

    // Disciplinas: do banco ou derivadas dinamicamente dos dados reais
    let disciplinas: Disciplina[] = (discRes.data || []).map((d: any) => ({
      id: d.id,
      disciplina: d.disciplina,
      codigo: d.codigo || d.disciplina?.slice(0, 4).toUpperCase(),
    }));

    if (disciplinas.length === 0) {
      const uniqueDisc = new Set<string>();
      orcamentos.forEach((o) => {
        if (o.disciplina) uniqueDisc.add(o.disciplina);
      });
      contratos.forEach((c) => {
        if (c.disciplina) uniqueDisc.add(c.disciplina);
      });
      disciplinas = Array.from(uniqueDisc).sort().map((d, idx) => ({
        id: `DISC_${String(idx + 1).padStart(3, '0')}`,
        disciplina: d,
        codigo: d.slice(0, 4).toUpperCase(),
      }));
    }

    // Subdisciplinas: do banco ou derivadas dinamicamente dos dados reais
    let subdisciplinas: Subdisciplina[] = (subdiscRes.data || []).map((sd: any) => ({
      id: sd.id,
      disciplina: sd.disciplina,
      cod_disciplina: sd.cod_disciplina || '',
      subdisciplina: sd.subdisciplina,
      cod_subdisciplina: sd.cod_subdisciplina || '',
    }));

    if (subdisciplinas.length === 0) {
      const uniqueSub = new Map<string, { disciplina: string; subdisciplina: string }>();
      orcamentos.forEach((o) => {
        if (o.disciplina && o.subdisciplina) {
          const key = `${o.disciplina.toUpperCase()}__${o.subdisciplina.toUpperCase()}`;
          if (!uniqueSub.has(key)) {
            uniqueSub.set(key, { disciplina: o.disciplina, subdisciplina: o.subdisciplina });
          }
        }
      });
      contratos.forEach((c) => {
        if (c.disciplina && c.subdisciplina) {
          const key = `${c.disciplina.toUpperCase()}__${c.subdisciplina.toUpperCase()}`;
          if (!uniqueSub.has(key)) {
            uniqueSub.set(key, { disciplina: c.disciplina, subdisciplina: c.subdisciplina });
          }
        }
      });
      subdisciplinas = Array.from(uniqueSub.values()).map((item, idx) => ({
        id: `SUB_${String(idx + 1).padStart(3, '0')}`,
        disciplina: item.disciplina,
        cod_disciplina: item.disciplina.slice(0, 4).toUpperCase(),
        subdisciplina: item.subdisciplina,
        cod_subdisciplina: item.subdisciplina.slice(0, 4).toUpperCase(),
      }));
    }

    return {
      obras,
      fornecedores,
      orcamentos,
      contratos,
      medicoes,
      disciplinas,
      subdisciplinas,
    };
  } catch (err) {
    console.error('Erro ao conectar ao Supabase para orçamentos:', err);
    return null;
  }
}

/**
 * Salva ou atualiza um contrato no Supabase (com fallback inteligente de colunas)
 */
export async function saveContratoSupabase(contrato: Contrato): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;

  try {
    if (hasExtendedContratoCols !== false) {
      const fullPayload = {
        id: contrato.id,
        num_sienge: contrato.num_sienge || '',
        empresa: contrato.empresa,
        obra: contrato.obra,
        disciplina: contrato.disciplina,
        subdisciplina: contrato.subdisciplina,
        valor_contrato: contrato.valor_contrato,
        valor_original: contrato.valor_original ?? contrato.valor_contrato,
        valor_aditivos: contrato.valor_aditivos || 0,
        aditivos: contrato.aditivos || [],
        categoria: contrato.categoria || 'Projeto',
        status: contrato.status || 'Ativo',
        distrato: contrato.distrato || null,
      };

      const { error } = await supabase.from('contratos_obras').upsert(fullPayload);
      if (!error) {
        hasExtendedContratoCols = true;
        await saveApropriacoesContrato(contrato);
        return true;
      }

      // Se falhou por coluna não existente, desativa o cache estendido e tenta colunas base
      if (
        error.message.includes('does not exist') ||
        error.message.includes('Could not find') ||
        error.code === '42703' ||
        error.code === 'PGRST204'
      ) {
        hasExtendedContratoCols = false;
      } else {
        console.error('Erro ao salvar contrato no Supabase:', error.message);
        return false;
      }
    }

    // Payload com colunas padrão pré-existentes
    const basePayload = {
      id: contrato.id,
      num_sienge: contrato.num_sienge || '',
      empresa: contrato.empresa,
      obra: contrato.obra,
      disciplina: contrato.disciplina,
      subdisciplina: contrato.subdisciplina,
      valor_contrato: contrato.valor_contrato,
      categoria: contrato.categoria || 'Projeto',
    };

    const { error: baseError } = await supabase.from('contratos_obras').upsert(basePayload);
    if (baseError) {
      console.error('Erro ao salvar colunas base do contrato no Supabase:', baseError.message);
      return false;
    }
    await saveApropriacoesContrato(contrato);
    return true;
  } catch (err) {
    console.error('Exceção ao salvar contrato no Supabase:', err);
    return false;
  }
}

/**
 * Exclui um contrato do Supabase e todas as medições vinculadas a ele
 */
export async function deleteContratoSupabase(id: string): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;
  try {
    const cleanId = String(id).trim();
    // Exclui medições vinculadas ao contrato para não deixar registros órfãos
    const { error: medErr } = await supabase
      .from('medicoes_contratos')
      .delete()
      .eq('contrato_id', cleanId);
    if (medErr) {
      console.warn('Aviso ao excluir medições vinculadas ao contrato no Supabase:', medErr.message);
    }

    const { error } = await supabase.from('contratos_obras').delete().eq('id', cleanId);
    if (error) {
      console.error('Erro ao excluir contrato no Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exceção ao excluir contrato no Supabase:', err);
    return false;
  }
}

/**
 * Salva ou atualiza uma medição no Supabase
 */
export async function saveMedicaoSupabase(medicao: Medicao): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;

  try {
    const payload = {
      id: medicao.id,
      contrato_id: medicao.contrato_id,
      empresa: medicao.empresa,
      obra: medicao.obra,
      etapa: medicao.etapa,
      percentual: medicao.percentual,
      data_prevista: medicao.data_prevista || null,
      data_medicao: medicao.data_medicao || null,
      data_referencia: medicao.data_referencia || null,
      mes_competencia: medicao.mes_competencia || '',
      valor_medicao: medicao.valor_medicao,
      status: medicao.status || 'A Medir',
      nf: medicao.nf || null,
      data_pagamento: medicao.data_pagamento || null,
    };

    const { error } = await supabase.from('medicoes_contratos').upsert(payload);
    if (error) {
      console.error('Erro ao salvar medição no Supabase:', error.message);
      return false;
    }

    // Parcela de apropriação: gravada à parte para não quebrar o salvamento se a coluna ainda não existir
    if (hasMedicaoApropriacaoCol !== false) {
      const { error: apErr } = await supabase
        .from('medicoes_contratos')
        .update({ apropriacao: medicao.apropriacao || null })
        .eq('id', medicao.id);
      if (!apErr) {
        hasMedicaoApropriacaoCol = true;
      } else if (isColunaAusente(apErr)) {
        hasMedicaoApropriacaoCol = false;
      } else {
        console.error('Erro ao salvar apropriação da medição no Supabase:', apErr.message);
      }
    }
    // Rateio congelado da medição (parcelas existentes quando o rateio do contrato mudou)
    if (hasMedicaoDistribuicaoCol !== false) {
      const { error: dsErr } = await supabase
        .from('medicoes_contratos')
        .update({ distribuicao: medicao.distribuicao?.length ? medicao.distribuicao : null })
        .eq('id', medicao.id);
      if (!dsErr) {
        hasMedicaoDistribuicaoCol = true;
      } else if (isColunaAusente(dsErr)) {
        hasMedicaoDistribuicaoCol = false;
        if (medicao.distribuicao?.length) {
          console.warn(
            `Medição ${medicao.id}: coluna "distribuicao" ausente em medicoes_contratos. Rode a migração do schema.sql para persistir o rateio congelado.`
          );
        }
      } else {
        console.error('Erro ao salvar rateio congelado da medição no Supabase:', dsErr.message);
      }
    }
    if (hasMedicaoApropriacaoCol === false && medicao.apropriacao) {
      console.warn(
        `Medição ${medicao.id}: coluna "apropriacao" ausente em medicoes_contratos. Rode a migração do schema.sql para persistir a parcela medida.`
      );
    }
    return true;
  } catch (err) {
    console.error('Exceção ao salvar medição no Supabase:', err);
    return false;
  }
}

/**
 * Exclui uma medição do Supabase
 */
export async function deleteMedicaoSupabase(id: string): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;
  try {
    const { error } = await supabase.from('medicoes_contratos').delete().eq('id', id);
    if (error) {
      console.error('Erro ao excluir medição no Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exceção ao excluir medição no Supabase:', err);
    return false;
  }
}

/**
 * Salva ou atualiza um item de Orçamento Base no Supabase
 */
export async function saveOrcamentoItemSupabase(item: ItemOrcamento): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseReady() || !supabase) {
    return { success: false, error: 'Supabase não está configurado ou cliente indisponível.' };
  }
  try {
    const cleanId = String(item.id).trim();
    const cleanObra = String(item.obra).trim();
    const cleanDisc = String(item.disciplina).trim();
    const cleanSub = String(item.subdisciplina || item.disciplina).trim();
    const cleanBase = Number(item.orcamento_base) || 0;
    const cleanContratado = Number(item.valor_contratado) || 0;
    const cleanSaldoContratar = item.saldo_a_contratar !== undefined && item.saldo_a_contratar !== null
      ? Number(item.saldo_a_contratar)
      : cleanBase - cleanContratado;
    const cleanMedido = Number(item.valor_medido) || 0;
    const cleanSaldoMedicao = item.saldo_medicao !== undefined && item.saldo_medicao !== null
      ? Number(item.saldo_medicao)
      : Math.max(0, cleanContratado - cleanMedido);

    if (hasExtendedOrcamentoCols !== false) {
      const fullPayload = {
        id: cleanId,
        obra: cleanObra,
        nome_obra: item.nome_obra || cleanObra,
        disciplina: cleanDisc,
        subdisciplina: cleanSub,
        orcamento_base: cleanBase,
        valor_contratado: cleanContratado,
        saldo_a_contratar: cleanSaldoContratar,
        valor_medido: cleanMedido,
        saldo_medicao: cleanSaldoMedicao,
        categoria: item.categoria || 'Projeto',
        status: item.status || 'A contratar',
        valor_tendencia: item.valor_tendencia !== undefined && item.valor_tendencia !== null ? Number(item.valor_tendencia) : null,
        justificativa_tendencia: item.justificativa_tendencia || null,
      };
      const { error } = await supabase.from('orcamentos_base').upsert(fullPayload);
      if (!error) {
        hasExtendedOrcamentoCols = true;
        await saveOrigemOrcamento(item);
        return { success: true };
      }
      if (
        error.message.includes('does not exist') ||
        error.message.includes('Could not find') ||
        error.code === '42703' ||
        error.code === 'PGRST204'
      ) {
        hasExtendedOrcamentoCols = false;
      } else {
        console.error('Erro ao salvar item de orçamento estendido no Supabase:', error.message);
        return { success: false, error: error.message };
      }
    }

    const basePayload = {
      id: cleanId,
      obra: cleanObra,
      nome_obra: item.nome_obra || cleanObra,
      disciplina: cleanDisc,
      subdisciplina: cleanSub,
      orcamento_base: cleanBase,
      categoria: item.categoria || 'Projeto',
      status: item.status || 'A contratar',
    };
    const { error: baseError } = await supabase.from('orcamentos_base').upsert(basePayload);
    if (baseError) {
      console.error('Erro ao salvar item de orçamento base no Supabase:', baseError.message);
      return { success: false, error: baseError.message };
    }
    await saveOrigemOrcamento(item);
    return { success: true };
  } catch (err: any) {
    console.error('Exceção ao salvar orçamento no Supabase:', err);
    return { success: false, error: err?.message || 'Falha de comunicação com o Supabase' };
  }
}

/**
 * Salva múltiplos itens de Orçamento Base no Supabase
 */
export async function saveOrcamentosBatchSupabase(items: ItemOrcamento[]): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseReady() || !supabase || items.length === 0) {
    return { success: false, error: 'Supabase não disponível ou lista vazia.' };
  }
  try {
    for (const item of items) {
      const res = await saveOrcamentoItemSupabase(item);
      if (!res.success) {
        return res;
      }
    }
    return { success: true };
  } catch (err: any) {
    console.error('Exceção ao salvar lote de orçamentos no Supabase:', err);
    return { success: false, error: err?.message || 'Erro ao persistir lote' };
  }
}

/**
 * Exclui um item de Orçamento Base do Supabase
 */
export async function deleteOrcamentoItemSupabase(id: string): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseReady() || !supabase) {
    return { success: false, error: 'Supabase não está configurado ou cliente indisponível.' };
  }
  try {
    const cleanId = String(id).trim();
    const { error } = await supabase.from('orcamentos_base').delete().eq('id', cleanId);
    if (error) {
      console.error('Erro ao excluir orçamento no Supabase:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    console.error('Exceção ao excluir orçamento no Supabase:', err);
    return { success: false, error: err?.message || 'Erro ao excluir orçamento' };
  }
}

/**
 * Salva ou atualiza uma obra no Supabase
 */
export async function saveObraSupabase(obra: Obra): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;
  try {
    if (hasExtendedObraCols !== false) {
      const fullPayload = {
        id: obra.id,
        cc: obra.cc || null,
        codigo: obra.codigo,
        nome: obra.nome,
        endereco: obra.endereco || null,
        status: obra.status || 'Ativa',
      };
      const { error } = await supabase.from('obras_cad').upsert(fullPayload);
      if (!error) {
        hasExtendedObraCols = true;
        return true;
      }
      if (error.message.includes('does not exist') || error.code === '42703') {
        hasExtendedObraCols = false;
      } else {
        console.error('Erro ao salvar obra no Supabase:', error.message);
        return false;
      }
    }

    const basePayload = {
      id: obra.id,
      cc: obra.cc || null,
      codigo: obra.codigo,
      nome: obra.nome,
      endereco: obra.endereco || null,
    };
    const { error: baseErr } = await supabase.from('obras_cad').upsert(basePayload);
    if (baseErr) {
      console.error('Erro ao salvar colunas base de obra no Supabase:', baseErr.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exceção ao salvar obra no Supabase:', err);
    return false;
  }
}

/**
 * Exclui uma obra do Supabase
 */
export async function deleteObraSupabase(id: string): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;
  try {
    const cleanId = String(id).trim();
    const { error } = await supabase.from('obras_cad').delete().eq('id', cleanId);
    if (error) {
      console.error('Erro ao excluir obra no Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exceção ao excluir obra no Supabase:', err);
    return false;
  }
}

/**
 * Exclui uma obra e TODOS os seus orçamentos, contratos e medições vinculados no Supabase
 */
export async function deleteObraCompletaSupabase(
  obra: Obra,
  idsVinculados?: {
    orcamentoIds?: string[];
    contratoIds?: string[];
    medicaoIds?: string[];
  }
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseReady() || !supabase) {
    return { success: false, error: 'Supabase não configurado.' };
  }

  try {
    const cleanId = String(obra.id).trim();
    const cleanCodigo = String(obra.codigo || '').trim();
    const cleanNome = String(obra.nome || '').trim();

    // 1. Excluir medições vinculadas
    if (idsVinculados?.medicaoIds && idsVinculados.medicaoIds.length > 0) {
      await supabase.from('medicoes_contratos').delete().in('id', idsVinculados.medicaoIds);
    }
    if (idsVinculados?.contratoIds && idsVinculados.contratoIds.length > 0) {
      await supabase.from('medicoes_contratos').delete().in('contrato_id', idsVinculados.contratoIds);
    }
    if (cleanCodigo) {
      await supabase.from('medicoes_contratos').delete().ilike('obra', cleanCodigo);
    }
    if (cleanNome && cleanNome.toUpperCase() !== cleanCodigo.toUpperCase()) {
      await supabase.from('medicoes_contratos').delete().ilike('obra', cleanNome);
    }

    // 2. Excluir contratos vinculados
    if (idsVinculados?.contratoIds && idsVinculados.contratoIds.length > 0) {
      await supabase.from('contratos_obras').delete().in('id', idsVinculados.contratoIds);
    }
    if (cleanCodigo) {
      await supabase.from('contratos_obras').delete().ilike('obra', cleanCodigo);
    }
    if (cleanNome && cleanNome.toUpperCase() !== cleanCodigo.toUpperCase()) {
      await supabase.from('contratos_obras').delete().ilike('obra', cleanNome);
    }

    // 3. Excluir orçamentos vinculados
    if (idsVinculados?.orcamentoIds && idsVinculados.orcamentoIds.length > 0) {
      await supabase.from('orcamentos_base').delete().in('id', idsVinculados.orcamentoIds);
    }
    if (cleanCodigo) {
      await supabase.from('orcamentos_base').delete().ilike('obra', cleanCodigo);
    }
    if (cleanNome && cleanNome.toUpperCase() !== cleanCodigo.toUpperCase()) {
      await supabase.from('orcamentos_base').delete().ilike('obra', cleanNome);
    }

    // 4. Excluir cadastro da obra em obras_cad (por id e por código)
    if (cleanId) {
      await supabase.from('obras_cad').delete().eq('id', cleanId);
    }
    if (cleanCodigo) {
      await supabase.from('obras_cad').delete().ilike('codigo', cleanCodigo);
    }

    return { success: true };
  } catch (err: any) {
    console.error('Exceção ao excluir obra completa no Supabase:', err);
    return { success: false, error: err?.message || 'Erro ao excluir obra completa do banco' };
  }
}

/**
 * Salva ou atualiza um fornecedor no Supabase
 */
export async function saveFornecedorSupabase(fornecedor: Fornecedor): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;
  try {
    const payload = {
      id: fornecedor.id,
      id_sienge: fornecedor.id_sienge || null,
      fornecedor: fornecedor.fornecedor,
      tipo: fornecedor.tipo || null,
    };
    const { error } = await supabase.from('fornecedores_cad').upsert(payload);
    if (error) {
      console.error('Erro ao salvar fornecedor no Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exceção ao salvar fornecedor no Supabase:', err);
    return false;
  }
}

/**
 * Exclui um fornecedor do Supabase
 */
export async function deleteFornecedorSupabase(id: string): Promise<boolean> {
  if (!isSupabaseReady() || !supabase) return false;
  try {
    const { error } = await supabase.from('fornecedores_cad').delete().eq('id', id);
    if (error) {
      console.error('Erro ao excluir fornecedor no Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('Exceção ao excluir fornecedor no Supabase:', err);
    return false;
  }
}

/**
 * Envia todos os dados locais em lote para o Supabase
 */
export async function syncAllLocalToSupabase(data: {
  obras: Obra[];
  fornecedores: Fornecedor[];
  orcamentos: ItemOrcamento[];
  contratos: Contrato[];
  medicoes: Medicao[];
}): Promise<{ success: boolean; message: string }> {
  if (!isSupabaseReady() || !supabase) {
    return { success: false, message: 'Supabase não está configurado em .env.local.' };
  }

  try {
    // 1. Obras
    for (const o of data.obras) {
      await saveObraSupabase(o);
    }

    // 2. Fornecedores
    for (const f of data.fornecedores) {
      await saveFornecedorSupabase(f);
    }

    // 3. Orçamentos Base
    for (const orc of data.orcamentos) {
      await saveOrcamentoItemSupabase(orc);
    }

    // 4. Contratos
    for (const c of data.contratos) {
      await saveContratoSupabase(c);
    }

    // 5. Medições
    for (const m of data.medicoes) {
      await saveMedicaoSupabase(m);
    }

    return {
      success: true,
      message: `Sincronização concluída com sucesso! (${data.contratos.length} contratos e ${data.medicoes.length} medições salvas na nuvem)`,
    };
  } catch (err: any) {
    console.error('Erro ao sincronizar em lote com o Supabase:', err);
    return {
      success: false,
      message: `Erro na sincronização: ${err.message || 'Falha de comunicação'}`,
    };
  }
}
