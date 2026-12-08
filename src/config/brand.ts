import type { CSSProperties } from 'react';

/**
 * Identidade visual (white label).
 *
 * Este é o ÚNICO arquivo que precisa ser alterado para aplicar a marca de um
 * cliente: nome, sigla do logotipo, site e paleta de cores. As cores são
 * injetadas como variáveis CSS no <html> (ver src/app/layout.tsx) e consumidas
 * pelos utilitários Tailwind `brand-*` definidos em src/app/globals.css.
 */
export const brand = {
  /** Nome completo da empresa, exibido em cabeçalhos, capas e rodapés. */
  name: 'Sua Empresa',
  /** Texto curto usado como logotipo (2 a 5 caracteres funcionam melhor). */
  shortName: 'LOGO',
  /** Site exibido no rodapé do login e nos relatórios. Deixe '' para ocultar. */
  website: 'www.suaempresa.com.br',
  /** Nome do produto, usado no título da aba do navegador e nos relatórios. */
  productName: 'Gestão Integrada de Apontamentos BIM',

  colors: {
    /** Fundo escuro da aplicação (modo escuro). */
    bg: '#041A24',
    /** Tom intermediário entre o fundo e a cor principal. */
    deep: '#072432',
    /** Cor principal (textos fortes, cabeçalhos, botões padrão). */
    primary: '#072B3B',
    /** Superfícies levemente elevadas. */
    raised: '#083042',
    /** Superfícies de cartões e painéis. */
    surface: '#0B384D',
    /** Hover de superfícies. */
    surfaceHover: '#0F4761',
    /** Cor de destaque (botões de ação, links, ícones). */
    accent: '#00A3C4',
    /** Hover da cor de destaque. */
    accentHover: '#008EA9',
    /** Variação clara da cor de destaque (textos no modo escuro). */
    accentLight: '#00C4EB',
    /** Segunda cor da marca, usada no final dos degradês. */
    secondary: '#10B981',
  },
} as const;

/** Variáveis CSS correspondentes à paleta, aplicadas no elemento <html>. */
export const brandCssVars = {
  '--color-brand-bg': brand.colors.bg,
  '--color-brand-deep': brand.colors.deep,
  '--color-brand': brand.colors.primary,
  '--color-brand-raised': brand.colors.raised,
  '--color-brand-surface': brand.colors.surface,
  '--color-brand-surface-hover': brand.colors.surfaceHover,
  '--color-brand-accent': brand.colors.accent,
  '--color-brand-accent-hover': brand.colors.accentHover,
  '--color-brand-accent-light': brand.colors.accentLight,
  '--color-brand-secondary': brand.colors.secondary,
} as CSSProperties;
