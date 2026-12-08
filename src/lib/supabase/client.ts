import { createClient } from '@supabase/supabase-js';
import { Apontamento, Projeto } from '@/types/apontamento';
import { ConflitoArcis } from '@/types/arcis';
import { compressImage } from '@/lib/image-compression';

// Configuração do Supabase Client usando variáveis de ambiente do Next.js
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Função auxiliar para verificar se o Supabase foi devidamente configurado
export const isSupabaseConfigured = (): boolean => {
  return Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
    supabaseUrl !== 'https://your-supabase-url.supabase.co' &&
    supabaseAnonKey !== 'your-anon-key'
  );
};

export const isForceMockMode = (): boolean => {
  return !isSupabaseConfigured();
};

// Instância única do cliente Supabase (ou null se não configurado)
export const supabase = isSupabaseConfigured()
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

// Função utilitária para fazer upload de imagens diretamente para o bucket 'clashes' com otimização WebP
export const uploadImageToClashesBucket = async (fileOrDataUrl: File | string): Promise<string> => {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error('Supabase não está configurado. Configure as variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no arquivo .env.local.');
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
export const MOCK_PROJETOS: Projeto[] = [];

// Mock data de Apontamentos com Múltiplas Imagens, Localização e Pavimento
export const MOCK_APONTAMENTOS: Apontamento[] = [];

// Mock data de Conflitos RSC (vazio na versão white label)
export const MOCK_CONFLITOS_ARCIS: ConflitoArcis[] = [];

