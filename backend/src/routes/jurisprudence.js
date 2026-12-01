import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { prisma } from '../server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DRIVE_LIBRARY_PATH = path.join(__dirname, '..', 'data', 'driveJurisprudence.json');
let driveSeedChecked = false;
import {
  cleanLegacyReadableText,
  fetchPageReadableContent,
} from '../utils/rssHelper.js';
import {
  fetchDizerODireitoByAllAreas,
  fetchDizerODireitoInformativosAndSumulas,
  fetchOfficialStfSumulasVinculantes,
  fetchOfficialStjSumulas,
  fetchTargetedCourtDecisions,
  fetchUpcomingJudgments,
  isDizerODireitoIndexOnlyPost,
  isInstitutionalNoise,
} from '../utils/officialCourtsScraper.js';

const router = express.Router();

// =====================================================================
// BASE CURADA DE ALTA INCIDÊNCIA EM CONCURSOS JURÍDICOS
// Súmulas Vinculantes (STF) + Precedentes Qualificados (Repercussão Geral, Repetitivos, Súmulas STF/STJ)
// Organizadas pelo ano real de aprovação / divulgação
// =====================================================================
const CURATED_LEGAL_LIBRARY = [
  // ---- SÚMULAS VINCULANTES (STF) ----
  {
    id: 'sv-61',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2024,
    publishedAt: '2024-09-25T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 61',
    area: 'Direito Constitucional',
    topics: ['Saúde Pública / SUS', 'Direitos Fundamentais', 'Tema 6 STF'],
    title: 'Súmula Vinculante 61 — Concessão judicial de medicamento registrado na ANVISA mas não incorporado ao SUS',
    summary:
      'A concessão judicial de medicamento registrado na ANVISA, mas não incorporado às listas de dispensação do Sistema Único de Saúde, deve observar as teses firmadas no julgamento do Tema 6 da Repercussão Geral (RE 566.471).',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-60',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2024,
    publishedAt: '2024-09-25T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 60',
    area: 'Direito Constitucional',
    topics: ['Saúde Pública / SUS', 'Tema 1234 STF', 'Competência'],
    title: 'Súmula Vinculante 60 — Governança judicial no fornecimento de medicamentos (Tema 1234)',
    summary:
      'O pedido e a análise administrativos de fármacos na rede pública de saúde, a judicialização do caso, bem ainda seus desdobramentos (administrativos e jurisdicionais), devem observar os termos dos 3 (três) acordos interfederativos (e seus fluxos) homologados pelo Supremo Tribunal Federal, em governança judicial colaborativa, no tema 1.234 da sistemática da repercussão geral (RE 1.366.243).',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-59',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2023,
    publishedAt: '2023-10-25T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 59',
    area: 'Direito Penal',
    topics: ['Tráfico Privilegiado', 'Dosimetria e Execução Penal', 'Lei de Drogas'],
    title: 'Súmula Vinculante 59 — Regime aberto e substituição de pena no tráfico privilegiado',
    summary:
      'É impositiva a fixação do regime aberto e a substituição da pena privativa de liberdade por restritiva de direitos quando reconhecida a figura do tráfico privilegiado (art. 33, § 4º, da Lei 11.343/2006) e ausentes vetores negativos na primeira fase da dosimetria (art. 59 do CP), observados os requisitos do art. 33, § 2º, alínea c, e do art. 44, ambos do Código Penal.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-58',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2020,
    publishedAt: '2020-08-20T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 58',
    area: 'Direito Tributário',
    topics: ['IPI', 'Zona Franca de Manaus', 'Crédito Tributário'],
    title: 'Súmula Vinculante 58 — Inexistência de direito a crédito presumido de IPI em insumos isentos',
    summary:
      'Inexiste direito a crédito presumido de IPI relativamente à entrada de insumos isentos, sujeitos à alíquota zero ou não tributáveis, o que não contraria o princípio da não cumulatividade.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-57',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2020,
    publishedAt: '2020-04-20T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 57',
    area: 'Direito Tributário',
    topics: ['Imunidade Tributária', 'Livros Digitais / E-books'],
    title: 'Súmula Vinculante 57 — Imunidade tributária dos livros eletrônicos (e-books)',
    summary:
      'A imunidade tributária constante do art. 150, VI, d, da CF/88 aplica-se à importação e comercialização, no mercado interno, do livro eletrônico (e-book) e dos suportes exclusivamente utilizados para fixá-los, como leitores de livros eletrônicos (e-readers), ainda que possuam funcionalidades acessórias.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-56',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2016,
    publishedAt: '2016-08-08T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 56',
    area: 'Direito Penal',
    topics: ['Execução Penal', 'Regime Prisional', 'Falta de Vagas'],
    title: 'Súmula Vinculante 56 — Falta de estabelecimento penal adequado',
    summary:
      'A falta de estabelecimento penal adequado não autoriza a manutenção do condenado em regime prisional mais gravoso, devendo-se observar, nessa hipótese, os parâmetros fixados no RE 641.320/RS.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-52',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2015,
    publishedAt: '2015-06-23T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 52',
    area: 'Direito Tributário',
    topics: ['IPTU', 'Imunidade Tributária'],
    title: 'Súmula Vinculante 52 — Imunidade de IPTU de imóveis alugados de entidades assistenciais',
    summary:
      'Ainda quando alugado a terceiros, permanece imune ao IPTU o imóvel pertencente a qualquer das entidades referidas pelo art. 150, VI, c, da Constituição Federal, desde que o valor dos aluguéis seja aplicado nas atividades para as quais tais entidades foram constituídas.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-45',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2015,
    publishedAt: '2015-04-08T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 45',
    area: 'Direito Processual Penal',
    topics: ['Tribunal do Júri', 'Competência', 'Foro por Prerrogativa'],
    title: 'Súmula Vinculante 45 — Competência do Tribunal do Júri prevalece sobre foro estadual',
    summary:
      'A competência constitucional do Tribunal do Júri prevalece sobre o foro por prerrogativa de função estabelecido exclusivamente pela Constituição estadual.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-44',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2015,
    publishedAt: '2015-04-08T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 44',
    area: 'Direito Administrativo',
    topics: ['Concursos Públicos', 'Exame Psicotécnico'],
    title: 'Súmula Vinculante 44 — Exigência de lei para exame psicotécnico em concurso',
    summary:
      'Só por lei se pode sujeitar a exame psicotécnico a habilitação de candidato a cargo público.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-43',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2015,
    publishedAt: '2015-04-08T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 43',
    area: 'Direito Administrativo',
    topics: ['Concursos Públicos', 'Provimento Derivado'],
    title: 'Súmula Vinculante 43 — Inconstitucionalidade de ascensão funcional sem concurso',
    summary:
      'É inconstitucional toda modalidade de provimento que propicie ao servidor investir-se, sem prévia aprovação em concurso público destinado ao seu provimento, em cargo que não integra a carreira na qual anteriormente investido.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-37',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2014,
    publishedAt: '2014-10-24T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 37',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos', 'Separação dos Poderes'],
    title: 'Súmula Vinculante 37 — Vedação ao Judiciário aumentar vencimentos por isonomia',
    summary:
      'Não cabe ao Poder Judiciário, que não tem função legislativa, aumentar vencimentos de servidores públicos sob o fundamento de isonomia.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-26',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2009,
    publishedAt: '2009-12-23T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 26',
    area: 'Direito Penal',
    topics: ['Crimes Hediondos', 'Progressão de Regime', 'Exame Criminológico'],
    title: 'Súmula Vinculante 26 — Progressão de regime em crimes hediondos e exame criminológico',
    summary:
      'Para efeito de progressão de regime no cumprimento de pena por crime hediondo, ou equiparado, o juízo da execução observará a inconstitucionalidade do art. 2º da Lei nº 8.072/90, sem prejuízo de avaliar se o condenado preenche os requisitos objetivos e subjetivos do benefício, podendo determinar, de modo fundamentado, a realização de exame criminológico.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-25',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2009,
    publishedAt: '2009-12-23T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 25',
    area: 'Direito Constitucional',
    topics: ['Direitos Fundamentais', 'Tratados Internacionais', 'Prisão Civil'],
    title: 'Súmula Vinculante 25 — Ilicitude da prisão civil de depositário infiel',
    summary:
      'É ilícita a prisão civil de depositário infiel, qualquer que seja a modalidade do depósito.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-24',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2009,
    publishedAt: '2009-12-11T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 24',
    area: 'Direito Penal',
    topics: ['Crimes Tributários', 'Lançamento Definitivo'],
    title: 'Súmula Vinculante 24 — Crime material contra a ordem tributária exige lançamento definitivo',
    summary:
      'Não se tipifica crime material contra a ordem tributária, previsto no art. 1º, incisos I a IV, da Lei nº 8.137/90, antes do lançamento definitivo do tributo.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-21',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2009,
    publishedAt: '2009-11-10T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 21',
    area: 'Direito Administrativo',
    topics: ['Processo Administrativo', 'Direito de Petição'],
    title: 'Súmula Vinculante 21 — Vedação de depósito prévio para recurso administrativo',
    summary:
      'É inconstitucional a exigência de depósito ou arrolamento prévios de dinheiro ou bens para admissibilidade de recurso administrativo.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-14',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2009,
    publishedAt: '2009-02-09T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 14',
    area: 'Direito Processual Penal',
    topics: ['Inquérito Policial', 'Ampla Defesa', 'Acesso aos Autos'],
    title: 'Súmula Vinculante 14 — Acesso do defensor às provas já documentadas no inquérito policial',
    summary:
      'É direito do defensor, no interesse do representado, ter acesso amplo aos elementos de prova que, já documentados em procedimento investigatório realizado por órgão com competência de polícia judiciária, digam respeito ao exercício do direito de defesa.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-13',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2008,
    publishedAt: '2008-08-29T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 13',
    area: 'Direito Administrativo',
    topics: ['Nepotismo', 'Princípios da Administração', 'Cargos em Comissão'],
    title: 'Súmula Vinculante 13 — Vedação ao nepotismo na Administração Pública',
    summary:
      'A nomeação de cônjuge, companheiro ou parente em linha reta, colateral ou por afinidade, até o terceiro grau, inclusive, da autoridade nomeante ou de servidor da mesma pessoa jurídica investido em cargo de direção, chefia ou assessoramento, para o exercício de cargo em comissão ou de confiança ou, ainda, de função gratificada na administração pública direta e indireta em qualquer dos poderes da União, dos Estados, do Distrito Federal e dos Municípios, compreendido o ajuste mediante designações recíprocas, viola a Constituição Federal.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-11',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2008,
    publishedAt: '2008-08-22T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 11',
    area: 'Direito Processual Penal',
    topics: ['Uso de Algemas', 'Prisão e Direitos Fundamentais'],
    title: 'Súmula Vinculante 11 — Uso excepcional de algemas e justificativa por escrito',
    summary:
      'Só é lícito o uso de algemas em casos de resistência e de fundado receio de fuga ou de perigo à integridade física própria ou alheia, por parte do preso ou de terceiros, justificada a excepcionalidade por escrito, sob pena de responsabilidade disciplinar, civil e penal do agente ou da autoridade e de nulidade da prisão ou do ato processual a que se refere, sem prejuízo da responsabilidade civil do Estado.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-10',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2008,
    publishedAt: '2008-06-18T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 10',
    area: 'Direito Constitucional',
    topics: ['Controle de Constitucionalidade', 'Reserva de Plenário'],
    title: 'Súmula Vinculante 10 — Cláusula de reserva de plenário (art. 97 da CF)',
    summary:
      'Viola a cláusula de reserva de plenário (CF, artigo 97) a decisão de órgão fracionário de tribunal que, embora não declare expressamente a inconstitucionalidade de lei ou ato normativo do Poder Público, afasta sua incidência, no todo ou em parte.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-8',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2008,
    publishedAt: '2008-06-20T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 8',
    area: 'Direito Tributário',
    topics: ['Prescrição e Decadência', 'Lei Complementar'],
    title: 'Súmula Vinculante 8 — Inconstitucionalidade dos prazos decenais previdenciários por lei ordinária',
    summary:
      'São inconstitucionais o parágrafo único do artigo 5º do Decreto-Lei nº 1.569/1977 e os artigos 45 e 46 da Lei nº 8.212/1991, que tratam de prescrição e decadência de crédito tributário.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-5',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2008,
    publishedAt: '2008-05-07T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 5',
    area: 'Direito Administrativo',
    topics: ['PAD', 'Servidores Públicos', 'Ampla Defesa'],
    title: 'Súmula Vinculante 5 — Ausência de advogado no PAD não ofende a Constituição',
    summary:
      'A falta de defesa técnica por advogado no processo administrativo disciplinar não ofende a Constituição.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },
  {
    id: 'sv-3',
    court: 'STF',
    kind: 'SUMULA_VINCULANTE',
    relevance: 'ALTA',
    publishedYear: 2007,
    publishedAt: '2007-06-06T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 3',
    area: 'Direito Administrativo',
    topics: ['TCU', 'Contraditório e Ampla Defesa', 'Aposentadoria'],
    title: 'Súmula Vinculante 3 — Contraditório e ampla defesa perante o TCU',
    summary:
      'Nos processos perante o Tribunal de Contas da União asseguram-se o contraditório e a ampla defesa quando da decisão puder resultar anulação ou revogação de ato administrativo que beneficie o interessado, excetuada a apreciação da legalidade do ato de concessão inicial de aposentadoria, reforma e pensão.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
  },

  // ---- PRECEDENTES QUALIFICADOS / INFORMATIVOS / SÚMULAS DE ALTA RELEVÂNCIA (STF e STJ) ----
  {
    id: 'prec-stf-tema-1068-2024',
    court: 'STF',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2024,
    publishedAt: '2024-09-12T12:00:00.000Z',
    sourceName: 'STF Repercussão Geral',
    referenceCode: 'Tema 1068 STF (RE 1.235.340)',
    area: 'Direito Processual Penal',
    topics: ['Tribunal do Júri', 'Execução Imediata da Pena', 'Soberania dos Veredictos'],
    title: 'Tema 1068 STF — Execução imediata da pena imposta pelo Tribunal do Júri',
    summary:
      'A soberania dos veredictos do Tribunal do Júri autoriza a imediata execução de condenação imposta pelo corpo de jurados, independentemente do total da pena aplicada.',
    fullContent:
      'TEMA 1068 DE REPERCUSSÃO GERAL (STF — RE 1.235.340)\n\nTese fixada:\n"A soberania dos veredictos do Tribunal do Júri autoriza a imediata execução de condenação imposta pelo corpo de jurados, independentemente do total da pena aplicada."\n\nRelevância para concursos jurídicos:\nSuperou o entendimento anterior que limitava a execução provisória no Júri apenas a penas iguais ou superiores a 15 anos (art. 492, I, "e", CPP). Hoje, qualquer condenação no Tribunal do Júri admite execução imediata.',
    url: 'https://portal.stf.jus.br/jurisprudenciaRepercussao/',
  },
  {
    id: 'prec-stf-tema-506-2024',
    court: 'STF',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2024,
    publishedAt: '2024-06-26T12:00:00.000Z',
    sourceName: 'STF Repercussão Geral',
    referenceCode: 'Tema 506 STF (RE 635.659)',
    area: 'Direito Penal',
    topics: ['Lei de Drogas', 'Porte de Maconha para Consumo', 'Critério Objetivo 40g'],
    title: 'Tema 506 STF — Descriminalização do porte de maconha para uso pessoal (critério de 40g)',
    summary:
      'Não comete infração penal quem adquirir, guardar, tiver em depósito, transportar ou trouxer consigo, para consumo pessoal, a substância cannabis sativa, sem prejuízo do reconhecimento da ilicitude extrapenal da conduta. Presume-se usuário quem possuir até 40 gramas ou seis plantas fêmeas.',
    fullContent:
      'TEMA 506 DE REPERCUSSÃO GERAL (STF — RE 635.659)\n\nTese fixada:\nNão comete infração penal quem adquirir, guardar, tiver em depósito, transportar ou trouxer consigo, para consumo pessoal, a substância cannabis sativa, permanecendo a natureza de ilícito administrativo.\n\nParâmetro quantitativo:\nAté que o Congresso Nacional legisle a respeito, presume-se usuário quem adquirir, guardar ou transportar até 40 gramas de cannabis sativa ou seis plantas fêmeas (presunção relativa, que pode ser afastada por indícios concretos de tráfico).',
    url: 'https://portal.stf.jus.br/jurisprudenciaRepercussao/',
  },
  {
    id: 'prec-stj-sum-667-2024',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2024,
    publishedAt: '2024-04-15T12:00:00.000Z',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 667 STJ',
    area: 'Direito Processual Penal',
    topics: ['Suspensão Condicional do Processo', 'Trancamento da Ação Penal', 'Atipicidade'],
    title: 'Súmula 667 STJ — Aceitação da suspensão condicional não impede trancamento por atipicidade',
    summary:
      'Eventual aceitação de proposta de suspensão condicional do processo não prejudica a análise do pedido de trancamento da ação penal quando evidente a atipicidade da conduta.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
  },
  {
    id: 'prec-stj-tema-1198-2025',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2025,
    publishedAt: '2025-03-13T12:00:00.000Z',
    sourceName: 'STJ Repetitivos',
    referenceCode: 'Tema 1198 STJ (Corte Especial)',
    area: 'Direito Processual Civil',
    topics: ['Litigância Predatória', 'Poder Geral de Cautela', 'Procuração Atualizada'],
    title: 'Tema 1198 STJ — Medidas judiciais contra litigância abusiva / predatória',
    summary:
      'Constatados indícios de litigância abusiva, o juiz pode exigir, de modo fundamentado e com observância à razoabilidade do caso concreto, a emenda da petição inicial para demonstrar o interesse de agir e a autenticidade da postulação.',
    fullContent:
      'TEMA REPETITIVO 1198 DO STJ (CORTE ESPECIAL — 2025)\n\nTese fixada:\n"Constatados indícios de litigância abusiva, o juiz pode exigir, de modo fundamentado e com observância à razoabilidade do caso concreto, a emenda da petição inicial para demonstrar o interesse de agir e a autenticidade da postulação."\n\nPonto-chave em provas:\nO magistrado não pode exigir documentos de forma genérica e automática; é obrigatória fundamentação concreta apontando os indícios de abuso.',
    url: 'https://processo.stj.jus.br/repetitivos/temas_repetitivos/',
  },
  {
    id: 'prec-stj-tema-1231-2024',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2024,
    publishedAt: '2024-06-12T12:00:00.000Z',
    sourceName: 'STJ Repetitivos',
    referenceCode: 'Tema 1231 STJ (Terceira Seção)',
    area: 'Direito Processual Penal',
    topics: ['Busca Pessoal', 'Fundada Suspeita', 'Nulidade de Provas'],
    title: 'Tema 1231 STJ — Requisitos objetivos da fundada suspeita na busca pessoal e veicular',
    summary:
      'A busca pessoal ou veicular sem mandado judicial exige fundada suspeita baseada em elementos concretos e objetivos, não bastando impressões subjetivas, nervosismo genérico ou denúncia anônima isolada.',
    url: 'https://processo.stj.jus.br/repetitivos/temas_repetitivos/',
  },
  {
    id: 'prec-stf-adi-6298-2023',
    court: 'STF',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2023,
    publishedAt: '2023-08-24T12:00:00.000Z',
    sourceName: 'STF Controle Concentrado',
    referenceCode: 'ADIs 6298, 6299, 6300 e 6305 STF',
    area: 'Direito Processual Penal',
    topics: ['Juiz das Garantias', 'Pacote Anticrime', 'Arquivamento do Inquérito'],
    title: 'ADIs 6298 a 6305 STF — Constitucionalidade obrigatória do Juiz das Garantias',
    summary:
      'O STF declarou constitucional a figura do Juiz das Garantias (art. 3º-A a 3º-F do CPP), estabelecendo sua implementação obrigatória pelos tribunais e fixando que não se aplica a processos de competência originária, Tribunal do Júri, violência doméstica e juizados especiais.',
    url: 'https://portal.stf.jus.br/',
  },
  {
    id: 'prec-stj-sum-650-2021',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2021,
    publishedAt: '2021-09-27T12:00:00.000Z',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 650 STJ',
    area: 'Direito Administrativo',
    topics: ['PAD', 'Servidores Públicos', 'Demissão Vinculada'],
    title: 'Súmula 650 STJ — Pena de demissão vinculada no PAD (art. 132 da Lei 8.112/90)',
    summary:
      'A autoridade administrativa não dispõe de discricionariedade para aplicar ao servidor pena diversa de demissão quando caracterizadas as hipóteses previstas no artigo 132 da Lei nº 8.112/1990.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
  },
  {
    id: 'prec-stj-sum-636-2019',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2019,
    publishedAt: '2019-06-27T12:00:00.000Z',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 636 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria da Pena', 'Reincidência', 'Maus Antecedentes'],
    title: 'Súmula 636 STJ — Folha de antecedentes criminais comprova reincidência e maus antecedentes',
    summary:
      'A folha de antecedentes criminais é documento suficiente a comprovar os maus antecedentes e a reincidência.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
  },
  {
    id: 'prec-stj-sum-599-2017',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2017,
    publishedAt: '2017-11-27T12:00:00.000Z',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 599 STJ',
    area: 'Direito Penal',
    topics: ['Princípio da Insignificância', 'Crimes contra a Administração Pública'],
    title: 'Súmula 599 STJ — Inaplicabilidade da insignificância aos crimes contra a Administração Pública',
    summary:
      'O princípio da insignificância é inaplicável aos crimes contra a administração pública.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
  },
  {
    id: 'prec-stj-sum-593-2017',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2017,
    publishedAt: '2017-11-06T12:00:00.000Z',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 593 STJ',
    area: 'Direito Penal',
    topics: ['Crimes contra a Dignidade Sexual', 'Estupro de Vulnerável'],
    title: 'Súmula 593 STJ — Irrelevância do consentimento no estupro de vulnerável',
    summary:
      'O crime de estupro de vulnerável se configura com a conjunção carnal ou prática de ato libidinoso com menor de 14 anos, sendo irrelevante eventual consentimento da vítima, sua experiência sexual anterior ou existência de relacionamento amoroso com o agente.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
  },
  {
    id: 'prec-stj-sum-582-2016',
    court: 'STJ',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 2016,
    publishedAt: '2016-09-19T12:00:00.000Z',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 582 STJ',
    area: 'Direito Penal',
    topics: ['Crimes contra o Patrimônio', 'Roubo', 'Teoria da Amotio'],
    title: 'Súmula 582 STJ — Consumação do roubo com a simples inversão da posse (Teoria da Amotio)',
    summary:
      'Consuma-se o crime de roubo com a inversão da posse do bem mediante emprego de violência ou grave ameaça, ainda que por breve tempo e em seguida à perseguição imediata ao agente e recuperação da coisa roubada, sendo prescindível a posse mansa e pacífica ou desvigiada.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
  },
  {
    id: 'prec-stf-sum-473-1969',
    court: 'STF',
    kind: 'PRECEDENTE',
    relevance: 'ALTA',
    publishedYear: 1969,
    publishedAt: '1969-12-03T12:00:00.000Z',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula 473 STF',
    area: 'Direito Administrativo',
    topics: ['Atos Administrativos', 'Autotutela', 'Anulação e Revogação'],
    title: 'Súmula 473 STF — Poder de autotutela da Administração Pública',
    summary:
      'A administração pode anular seus próprios atos, quando eivados de vícios que os tornam ilegais, porque deles não se originam direitos; ou revogá-los, por motivo de conveniência ou oportunidade, respeitados os direitos adquiridos, e ressalvada, em todos os casos, a apreciação judicial.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumula',
  },
];

const AREA_RULES = [
  {
    area: 'Direito Processual Penal',
    keywords: [
      'habeas corpus', 'prisao preventiva', 'prisao temporaria', 'prisao em flagrante',
      'inquerito policial', 'busca e apreensao', 'busca pessoal', 'busca domiciliar',
      'interceptacao telefonica', 'tribunal do juri', 'juri', 'nulidade processual',
      'cadeia de custodia', 'acordo de nao persecucao', 'anpp', 'audiencia de custodia',
      'juiz das garantias', 'competencia criminal', 'revisao criminal', 'acao penal',
      'processo penal', 'cpp', 'pronuncia', 'denuncia', 'reconhecimento fotografico',
      'ingresso em domicilio', 'suspensao condicional do processo',
    ],
  },
  {
    area: 'Direito Penal',
    keywords: [
      'homicidio', 'furto', 'roubo', 'latrocinio', 'estelionato', 'trafico de drogas',
      'lei de drogas', 'dosimetria', 'pena base', 'reincidencia', 'insignificancia',
      'crime hediondo', 'execucao penal', 'progressao de regime', 'livramento condicional',
      'maria da penha', 'violencia domestica', 'feminicidio', 'estupro', 'peculato',
      'corrupcao', 'lavagem de dinheiro', 'organizacao criminosa', 'porte de arma',
      'desarmamento', 'codigo penal', 'prescricao penal', 'extincao da punibilidade',
      'indulto', 'remicao', 'atenuante', 'agravante', 'crime',
    ],
  },
  {
    area: 'Direito Administrativo',
    keywords: [
      'servidor publico', 'servidores publicos', 'concurso publico', 'improbidade administrativa',
      'licitacao', 'licitacoes', 'contrato administrativo', 'ato administrativo', 'pad',
      'processo administrativo disciplinar', 'demissao', 'nepotismo', 'desapropriacao',
      'responsabilidade civil do estado', 'agencia reguladora', 'concessao de servico',
      'poder de policia', 'administracao publica', 'tombamento', 'servidor', 'cargo publico',
      'policiais penais', 'subsidio', 'tcu',
    ],
  },
  {
    area: 'Direito Constitucional',
    keywords: [
      'adi', 'adc', 'adpf', 'inconstitucionalidade', 'constitucionalidade', 'repercussao geral',
      'constituicao federal', 'direitos fundamentais', 'liberdade de expressao',
      'separacao dos poderes', 'federalismo', 'competencia legislativa', 'mandado de seguranca',
      'mandado de injuncao', 'habeas data', 'acao popular', 'clausula petrea',
      'emenda constitucional', 'foro por prerrogativa', 'imunidade parlamentar',
      'reserva de plenario', 'sus',
    ],
  },
  {
    area: 'Direito Tributário',
    keywords: [
      'tributo', 'tributario', 'imposto', 'icms', 'iss', 'iptu', 'ipva', 'itbi', 'irpf',
      'irpj', 'pis', 'cofins', 'csll', 'ipi', 'execucao fiscal', 'fisco', 'receita federal',
      'contribuicao social', 'contribuicoes', 'imunidade tributaria', 'isencao fiscal',
      'lancamento tributario', 'ctn', 'credito tributario',
    ],
  },
  {
    area: 'Direito Processual Civil',
    keywords: [
      'cpc', 'processo civil', 'recurso especial', 'recurso extraordinario',
      'agravo de instrumento', 'embargos de declaracao', 'acao rescisoria',
      'cumprimento de sentenca', 'penhora', 'honorarios advocaticios', 'honorarios sucumbenciais',
      'coisa julgada', 'tutela de urgencia', 'justica gratuita', 'prescricao intercorrente',
      'litisconsorcio', 'acao civil publica', 'litigancia abusiva', 'litigancia predatoria',
    ],
  },
  {
    area: 'Direito do Consumidor',
    keywords: [
      'consumidor', 'cdc', 'plano de saude', 'planos de saude', 'companhia aerea',
      'instituicao financeira', 'fraude bancaria', 'negativacao indevida', 'spc', 'serasa',
      'cartao de credito', 'emprestimo consignado',
    ],
  },
  {
    area: 'Direito Civil',
    keywords: [
      'dano moral', 'danos morais', 'indenizacao', 'responsabilidade civil', 'contrato',
      'aluguel', 'locacao', 'imovel', 'usucapiao', 'condominio', 'divorcio', 'alimentos',
      'pensao alimenticia', 'guarda compartilhada', 'uniao estavel', 'inventario', 'heranca',
      'testamento', 'sucessao', 'posse', 'propriedade', 'codigo civil', 'bem de familia',
    ],
  },
  {
    area: 'Direito do Trabalho',
    keywords: [
      'trabalhista', 'clt', 'vinculo empregaticio', 'terceirizacao', 'fgts', 'salario',
      'sindicato', 'greve', 'jornada de trabalho', 'horas extras', 'pejotizacao',
    ],
  },
  {
    area: 'Direito Previdenciário',
    keywords: [
      'inss', 'aposentadoria', 'previdenciario', 'previdencia', 'bpc', 'loas',
      'auxilio doenca', 'pensao por morte', 'beneficio previdenciario',
    ],
  },
  {
    area: 'Direito Empresarial',
    keywords: [
      'falencia', 'recuperacao judicial', 'sociedade anonima', 'sociedade limitada',
      'titulo de credito', 'duplicata', 'cheque', 'propriedade industrial', 'marca', 'patente',
    ],
  },
  {
    area: 'Direito Ambiental',
    keywords: [
      'ambiental', 'meio ambiente', 'desmatamento', 'ibama', 'area de preservacao',
      'codigo florestal', 'crime ambiental', 'propter rem',
    ],
  },
  {
    area: 'Direito Eleitoral',
    keywords: [
      'eleitoral', 'tse', 'eleicoes', 'inelegibilidade', 'ficha limpa',
      'partido politico', 'campanha eleitoral',
    ],
  },
];

const TOPIC_RULES = [
  { topic: 'Prisão Preventiva e Cautelares', keywords: ['prisao preventiva', 'cautelar', 'audiencia de custodia', 'flagrante', 'habeas corpus', 'algemas'] },
  { topic: 'Provas, Buscas e Nulidades', keywords: ['busca e apreensao', 'busca pessoal', 'domicilio', 'interceptacao', 'cadeia de custodia', 'reconhecimento', 'prova ilicita', 'nulidade', 'inquerito'] },
  { topic: 'Dosimetria e Execução Penal', keywords: ['dosimetria', 'pena base', 'atenuante', 'reincidencia', 'execucao penal', 'progressao de regime', 'remicao', 'indulto', 'regime prisional'] },
  { topic: 'Tráfico e Lei de Drogas', keywords: ['trafico', 'drogas', 'entorpecente', 'trafico privilegiado', 'maconha', 'cannabis'] },
  { topic: 'Crimes contra o Patrimônio', keywords: ['furto', 'roubo', 'latrocinio', 'estelionato', 'apropriacao indebita', 'insignificancia'] },
  { topic: 'Violência Doméstica / Maria da Penha', keywords: ['maria da penha', 'violencia domestica', 'feminicidio', 'medida protetiva'] },
  { topic: 'Tribunal do Júri', keywords: ['tribunal do juri', 'juri', 'pronuncia', 'homicidio'] },
  { topic: 'Improbidade Administrativa', keywords: ['improbidade', 'ato de improbidade', 'enriquecimento ilicito'] },
  { topic: 'Servidores Públicos e Concursos', keywords: ['servidor', 'concurso publico', 'pad', 'demissao', 'nepotismo', 'cargo em comissao', 'psicotecnico', 'policiais'] },
  { topic: 'Licitações e Contratos Públicos', keywords: ['licitacao', 'licitacoes', 'contrato administrativo', 'concessao'] },
  { topic: 'Atos e Responsabilidade do Estado', keywords: ['ato administrativo', 'autotutela', 'responsabilidade civil do estado', 'desapropriacao'] },
  { topic: 'Controle de Constitucionalidade', keywords: ['adi', 'adc', 'adpf', 'inconstitucional', 'constitucionalidade', 'repercussao geral', 'reserva de plenario'] },
  { topic: 'Direitos e Garantias Fundamentais', keywords: ['direitos fundamentais', 'liberdade de expressao', 'privacidade', 'lgpd', 'ampla defesa', 'presuncao de inocencia', 'depositario infiel', 'saude', 'sus'] },
  { topic: 'Responsabilidade Civil e Danos Morais', keywords: ['dano moral', 'danos morais', 'indenizacao', 'responsabilidade civil'] },
  { topic: 'Família e Sucessões', keywords: ['alimentos', 'pensao alimenticia', 'divorcio', 'guarda', 'uniao estavel', 'inventario', 'heranca', 'bem de familia'] },
  { topic: 'Contratos, Bancos e Consumidor', keywords: ['consumidor', 'cdc', 'plano de saude', 'banco', 'fraude', 'contrato', 'locacao', 'imovel'] },
  { topic: 'Tributos e Execução Fiscal', keywords: ['icms', 'iss', 'iptu', 'irpf', 'pis', 'cofins', 'ipi', 'tributo', 'execucao fiscal', 'imposto', 'lancamento', 'imunidade tributaria'] },
  { topic: 'Recursos, Honorários e Execução Civil', keywords: ['honorarios', 'penhora', 'cumprimento de sentenca', 'recurso especial', 'recurso extraordinario', 'coisa julgada', 'justica gratuita', 'litigancia'] },
  { topic: 'Previdência e Benefícios (INSS)', keywords: ['inss', 'aposentadoria', 'bpc', 'previdenciario', 'pensao por morte'] },
  { topic: 'Relações de Trabalho e Terceirização', keywords: ['terceirizacao', 'pejotizacao', 'clt', 'trabalhista', 'vinculo empregaticio'] },
  { topic: 'ECA / Criança e Adolescente', keywords: ['eca', 'menor', 'adolescente', 'crianca', 'ato infracional'] },
];

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isUpcomingJudgmentText(title, summary) {
  const norm = normalizeText(`${title} ${summary}`);
  return /\b(pauta|vai julgar|julgara|julga nesta|julga hoje|julga amanha|retoma julgamento|comeca a julgar|em pauta|proxima sessao|sessao plenaria|afeta recurso|definira se|vai decidir)\b/.test(
    norm
  );
}

function extractScheduledDateHint(text) {
  const str = String(text || '');
  const br = /\b(\d{2}\/\d{2}\/\d{4})\b/.exec(str);
  if (br) return br[1];
  const dayMonth =
    /\b(\d{1,2}\s+de\s+(?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))\b/i.exec(
      str
    );
  if (dayMonth) return dayMonth[1];
  const wd =
    /\b(nesta\s+(?:segunda|ter[cç]a|quarta|quinta|sexta)(?:-feira)?|hoje|amanh[ãa]|pr[oó]xima\s+sess[ãa]o)\b/i.exec(
      str
    );
  if (wd) return wd[1];
  return '';
}

function computeRelevance(kind, title, summary, sourceName) {
  if (kind === 'SUMULA_VINCULANTE' || kind === 'PRECEDENTE') return 'ALTA';
  const norm = normalizeText(`${title} ${summary} ${sourceName}`);
  const highSignals = [
    'informativo', 'repercussao geral', 'tema repetitivo', 'recurso repetitivo',
    'sumula', 'plenario', 'corte especial', 'terceira secao', 'primeira secao',
    'segunda secao', 'mudanca de entendimento', 'overruling', 'inconstitucional',
    'adi ', 'adpf ', 'adc ', 'dizer o direito', 'fixa tese', 'tese fixada',
  ];
  if (highSignals.some((sig) => norm.includes(sig))) return 'ALTA';
  return 'RELEVANTE';
}

function resolvePublishedYear(publishedAt, explicitYear = null, title = '') {
  if (explicitYear && Number(explicitYear) >= 1960 && Number(explicitYear) <= 2100) {
    return Number(explicitYear);
  }
  const dt = new Date(publishedAt);
  if (!Number.isNaN(dt.getTime())) {
    const y = dt.getFullYear();
    if (y >= 1960 && y <= 2100) return y;
  }
  const m = /\b(202\d|201\d|200\d)\b/.exec(String(title || ''));
  if (m) return Number(m[1]);
  return new Date().getFullYear();
}

function classifyLegalDocument(
  title,
  summary,
  defaultCourt = 'STJ',
  extraCategories = [],
  areaHint = '',
  sourceName = ''
) {
  const combinedText = `${title} ${summary} ${areaHint} ${(extraCategories || []).join(' ')}`;
  const norm = ` ${normalizeText(combinedText)} `;

  // 1. Tribunal
  let court = defaultCourt;
  if (court === 'AUTO') {
    const hasStf =
      /\bstf\b|supremo tribunal federal|sumula vinculante|\badi\b|\badpf\b|repercussao geral|info\s*1\d{3}/i.test(
        norm
      );
    const hasStj =
      /\bstj\b|superior tribunal de justica|recurso especial|tema repetitivo|\bresp\b|info\s*[789]\d{2}/i.test(
        norm
      );
    if (hasStf && !hasStj) court = 'STF';
    else if (hasStj) court = 'STJ';
    else court = 'STJ';
  }

  // 2. Categoria estruturada: SUMULA_VINCULANTE | PRECEDENTE | PAUTA | DECISAO
  let kind = 'DECISAO';
  if (/sumula vinculante/.test(norm)) {
    kind = 'SUMULA_VINCULANTE';
    court = 'STF';
  } else if (
    /\b(informativo|repercussao geral|tema repetitivo|recurso repetitivo|sumula|irdr|iac|corte especial|fixa tese|tese fixada|adi \d|adpf \d|adc \d)\b/.test(
      norm
    )
  ) {
    kind = 'PRECEDENTE';
  } else if (isUpcomingJudgmentText(title, summary)) {
    kind = 'PAUTA';
  }

  // 3. Código de referência
  let referenceCode = '';
  const refMatch =
    /\b(S[úu]mula\s+Vinculante\s+n?[º°.]?\s*\d+|Informativo\s+n?[º°.]?\s*\d+(?:\s*(?:do\s*)?(?:STF|STJ))?|S[úu]mula\s+n?[º°.]?\s*\d+(?:\s*(?:STF|STJ))?|(?:ADI|ADC|ADPF|RE|ARE|HC|RHC|REsp|AREsp|EREsp|RMS|MS|Tema)\s+n?[º°.]?\s*[\d.]+)\b/i.exec(
      `${title} ${summary}`
    );
  if (refMatch) {
    referenceCode = refMatch[1].replace(/\s+/g, ' ').trim();
  }

  // 4. Área do Direito
  let bestArea = court === 'STF' ? 'Direito Constitucional' : 'Direito Civil';
  let bestScore = 0;

  for (const rule of AREA_RULES) {
    let score = 0;
    const areaNorm = normalizeText(rule.area);
    if (norm.includes(areaNorm)) score += 6;
    for (const kw of rule.keywords) {
      if (norm.includes(` ${kw} `) || norm.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestArea = rule.area;
    }
  }

  // 5. Conteúdos / Temas
  const topics = [];
  for (const cat of extraCategories || []) {
    const clean = String(cat || '').trim();
    if (
      clean.length >= 3 &&
      clean.length <= 42 &&
      !/^(stf|stj|informativo|noticias?)$/i.test(clean) &&
      !topics.includes(clean)
    ) {
      topics.push(clean);
      if (topics.length >= 3) break;
    }
  }
  for (const rule of TOPIC_RULES) {
    if (topics.length >= 4) break;
    if (rule.keywords.some((kw) => norm.includes(kw)) && !topics.includes(rule.topic)) {
      topics.push(rule.topic);
    }
  }
  if (topics.length === 0) {
    topics.push(
      kind === 'SUMULA_VINCULANTE'
        ? 'Súmula Vinculante STF'
        : kind === 'PRECEDENTE'
        ? 'Precedente Qualificado'
        : kind === 'PAUTA'
        ? 'Pauta de Julgamento'
        : 'Julgado Recente'
    );
  }

  const relevance = computeRelevance(kind, title, summary, sourceName);

  return {
    court,
    kind,
    relevance,
    referenceCode,
    area: areaHint || bestArea,
    topics,
    scheduledDate: kind === 'PAUTA' ? extractScheduledDateHint(`${title} ${summary}`) : '',
  };
}

async function ensureSeedLibrary() {
  if (driveSeedChecked) return;

  // Normaliza eventuais Súmulas Vinculantes salvas com tipo antigo
  await prisma.$executeRawUnsafe(`
    UPDATE "JurisprudenceItem"
    SET "kind" = 'SUMULA_VINCULANTE', "relevance" = 'ALTA'
    WHERE "kind" IN ('SUMULA', 'PRECEDENTE')
      AND (lower("referenceCode") LIKE '%vinculante%' OR lower("title") LIKE '%vinculante%')
  `);
  await prisma.$executeRawUnsafe(`
    UPDATE "JurisprudenceItem"
    SET "publishedYear" = CAST(strftime('%Y', "publishedAt") AS INTEGER)
    WHERE COALESCE("publishedYear", 0) < 1960 AND "publishedAt" IS NOT NULL
  `);

  // Verifica se a biblioteca consolidada do Drive (v3.1.0) já está no banco local
  const driveCountRow = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) as total FROM "JurisprudenceItem" WHERE "id" LIKE 'drive-%'`
  );
  const existingDriveCount = Number(driveCountRow?.[0]?.total || 0);

  let libraryToSeed = [...CURATED_LEGAL_LIBRARY];
  if (fs.existsSync(DRIVE_LIBRARY_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DRIVE_LIBRARY_PATH, 'utf8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        libraryToSeed = [...parsed, ...CURATED_LEGAL_LIBRARY];
      }
    } catch (err) {
      console.error('[DriveLibrary Load Error]', err?.message || err);
    }
  }

  // Só executa o batch de inserção se faltarem registros do Drive no banco
  if (existingDriveCount < 1100) {
    // Remove duplicatas antigas da base curada de SV (sv-*) se agora temos drive-sv-* completos
    await prisma.$executeRawUnsafe(
      `DELETE FROM "JurisprudenceItem" WHERE "id" LIKE 'sv-%' OR "id" LIKE 'sum-sv-%' OR "id" LIKE 'sum-stj-%' OR "id" LIKE 'sum-stf-%'`
    ).catch(() => {});

    try {
      await prisma.$executeRawUnsafe('BEGIN TRANSACTION;');
      for (const item of libraryToSeed) {
        const fullContent =
          item.fullContent ||
          `${(item.referenceCode || item.title).toUpperCase()} (${item.court} • ${item.publishedYear})\n\nENUNCIADO OFICIAL:\n${item.summary}`;

        await prisma.$executeRawUnsafe(
          `INSERT OR IGNORE INTO "JurisprudenceItem"
            ("id", "court", "kind", "sourceName", "referenceCode", "area", "topicsJson", "title", "summary", "fullContent", "url", "publishedAt", "publishedYear", "relevance", "scheduledDate", "notifyEnabled", "isRead", "notes")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, 0, '')`,
          item.id,
          item.court,
          item.kind,
          item.sourceName || 'Biblioteca Jurídica',
          item.referenceCode || '',
          item.area,
          JSON.stringify(item.topics || []),
          item.title,
          item.summary || '',
          fullContent,
          item.url || '',
          item.publishedAt || `${item.publishedYear || 2024}-06-15T12:00:00.000Z`,
          Number(item.publishedYear) || 2024,
          item.relevance || 'ALTA'
        );
      }
      await prisma.$executeRawUnsafe('COMMIT;');
    } catch (err) {
      await prisma.$executeRawUnsafe('ROLLBACK;').catch(() => {});
      console.error('[SeedLibrary Transaction Error]', err?.message || err);
    }
  }

  driveSeedChecked = true;
}

async function purgeJunkRecords() {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT "id", "title", "summary", "fullContent", "url", "sourceName", "kind" FROM "JurisprudenceItem"`
  );
  let removed = 0;
  for (const row of rows) {
    // Nunca apaga a biblioteca curada offline nem cadastros manuais do usuário
    if (
      String(row.id).startsWith('drive-') ||
      String(row.id).startsWith('sv-') ||
      String(row.id).startsWith('prec-') ||
      String(row.id).startsWith('jur-custom-')
    ) {
      continue;
    }

    const url = String(row.url || '');
    const title = String(row.title || '');
    const summary = String(row.summary || '');
    const fullContent = String(row.fullContent || '');
    const sourceName = String(row.sourceName || '');

    const isGoogleNewsStub =
      /news\.google\.com/i.test(url) ||
      (/&nbsp;|stf noticias|stj noticias/i.test(`${summary} ${fullContent}`) &&
        fullContent.length < 320);

    const isDodIndex =
      sourceName === 'Dizer o Direito' &&
      isDizerODireitoIndexOnlyPost(title, summary, fullContent);

    const isNoise =
      row.kind !== 'SUMULA_VINCULANTE' && isInstitutionalNoise(title, summary);

    if (isGoogleNewsStub || isDodIndex || isNoise) {
      await prisma.$executeRawUnsafe(`DELETE FROM "JurisprudenceItem" WHERE "id" = ?`, row.id);
      removed += 1;
    }
  }
  return removed;
}

async function upsertJurisprudenceRecord(rec) {
  const publishedYear = resolvePublishedYear(rec.publishedAt, rec.publishedYear, rec.title);
  const cleanedFull = cleanLegacyReadableText(rec.fullContent || '');
  const relevance = rec.relevance || computeRelevance(rec.kind, rec.title, rec.summary, rec.sourceName);

  await prisma.$executeRawUnsafe(
    `INSERT INTO "JurisprudenceItem"
      ("id", "court", "kind", "sourceName", "referenceCode", "area", "topicsJson", "title", "summary", "fullContent", "url", "publishedAt", "publishedYear", "relevance", "scheduledDate", "notifyEnabled", "isRead", "notes")
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '')
     ON CONFLICT("id") DO UPDATE SET
       "title" = excluded."title",
       "kind" = excluded."kind",
       "summary" = CASE WHEN excluded."summary" != '' THEN excluded."summary" ELSE "JurisprudenceItem"."summary" END,
       "fullContent" = CASE WHEN length(excluded."fullContent") >= 120 THEN excluded."fullContent" ELSE "JurisprudenceItem"."fullContent" END,
       "sourceName" = CASE WHEN excluded."sourceName" != '' THEN excluded."sourceName" ELSE "JurisprudenceItem"."sourceName" END,
       "area" = excluded."area",
       "topicsJson" = excluded."topicsJson",
       "publishedYear" = excluded."publishedYear",
       "relevance" = excluded."relevance",
       "scheduledDate" = CASE WHEN excluded."scheduledDate" != '' THEN excluded."scheduledDate" ELSE "JurisprudenceItem"."scheduledDate" END,
       "referenceCode" = CASE WHEN excluded."referenceCode" != '' THEN excluded."referenceCode" ELSE "JurisprudenceItem"."referenceCode" END`,
    rec.id,
    rec.court,
    rec.kind,
    rec.sourceName || '',
    rec.referenceCode || '',
    rec.area,
    JSON.stringify(rec.topics || []),
    rec.title,
    rec.summary || '',
    cleanedFull,
    rec.url || '',
    rec.publishedAt || new Date().toISOString(),
    publishedYear,
    relevance,
    rec.scheduledDate || '',
    rec.notifyEnabled ? 1 : 0
  );
}

async function syncAllLegalSources() {
  await ensureSeedLibrary();
  const removedJunk = await purgeJunkRecords();

  const stats = {
    syncedDecisions: 0,
    syncedPrecedentes: 0,
    syncedSumulasVinculantes: 0,
    syncedDizerODireito: 0,
    syncedPautas: 0,
    removedJunk,
    newPautaTitles: [],
    errors: [],
  };

  const existingPautas = new Set(
    (
      await prisma.$queryRawUnsafe(`SELECT "id" FROM "JurisprudenceItem" WHERE "kind" = 'PAUTA'`)
    ).map((r) => r.id)
  );

  // 1. Dizer o Direito (Informativos + Decisões em todas as áreas, sem lixo promocional)
  try {
    const [byAreas, infosAndSumulas] = await Promise.all([
      fetchDizerODireitoByAllAreas(10),
      fetchDizerODireitoInformativosAndSumulas(45),
    ]);

    const seenDod = new Set();
    const combinedDod = [...infosAndSumulas, ...byAreas].filter((p) => {
      if (!p.url || seenDod.has(p.url)) return false;
      seenDod.add(p.url);
      return !isInstitutionalNoise(p.title, p.summary);
    });

    for (const item of combinedDod) {
      const classified = classifyLegalDocument(
        item.title,
        `${item.summary} ${(item.fullContent || '').slice(0, 700)}`,
        'AUTO',
        item.categories || [],
        item.areaHint || '',
        'Dizer o Direito'
      );

      const id = `dod-${crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 20)}`;
      const kind = classified.kind === 'PAUTA' ? 'DECISAO' : classified.kind;

      await upsertJurisprudenceRecord({
        id,
        court: classified.court,
        kind,
        relevance: classified.relevance,
        sourceName: 'Dizer o Direito',
        referenceCode: classified.referenceCode || 'Dizer o Direito',
        area: classified.area,
        topics: classified.topics,
        title: item.title,
        summary: item.summary || (item.fullContent || '').slice(0, 420),
        fullContent: item.fullContent || item.summary || '',
        url: item.url,
        publishedAt: item.publishedAt,
      });

      stats.syncedDizerODireito += 1;
      if (kind === 'PRECEDENTE') stats.syncedPrecedentes += 1;
      else if (kind === 'SUMULA_VINCULANTE') stats.syncedSumulasVinculantes += 1;
      else stats.syncedDecisions += 1;
    }
  } catch (err) {
    stats.errors.push(`Dizer o Direito: ${err?.message || 'falha'}`);
  }

  // 2. Decisões e Precedentes Qualificados oficiais do STF e STJ
  try {
    const courtDecisions = await fetchTargetedCourtDecisions();
    for (let i = 0; i < courtDecisions.length; i += 1) {
      const item = courtDecisions[i];
      let fullContent = item.fullContent || '';

      if (fullContent.length < 300 && i < 16 && !item.url.includes('news.google.com')) {
        try {
          const extracted = await fetchPageReadableContent(item.url, 9000);
          if (extracted && extracted.length >= 220) fullContent = extracted;
        } catch {
          // Extrai sob demanda ao clicar em Ler Teor
        }
      }

      const classified = classifyLegalDocument(
        item.title,
        `${item.summary} ${fullContent.slice(0, 500)}`,
        item.court || 'AUTO',
        item.categories || [],
        '',
        item.sourceName
      );

      const id = `jur-${crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 20)}`;
      const isPauta = classified.kind === 'PAUTA';

      await upsertJurisprudenceRecord({
        id,
        court: item.court && item.court !== 'AUTO' ? item.court : classified.court,
        kind: classified.kind,
        relevance: classified.relevance,
        sourceName: item.sourceName || `${item.court} Oficial`,
        referenceCode: classified.referenceCode || '',
        area: classified.area,
        topics: classified.topics,
        title: item.title,
        summary: item.summary || fullContent.slice(0, 420),
        fullContent: fullContent || item.summary || '',
        url: item.url,
        publishedAt: item.publishedAt,
        scheduledDate: classified.scheduledDate || '',
        notifyEnabled: isPauta,
      });

      if (isPauta) {
        stats.syncedPautas += 1;
        if (!existingPautas.has(id)) {
          stats.newPautaTitles.push(`[${classified.court}] ${item.title}`);
        }
      } else if (classified.kind === 'PRECEDENTE') {
        stats.syncedPrecedentes += 1;
      } else {
        stats.syncedDecisions += 1;
      }
    }
  } catch (err) {
    stats.errors.push(`STF/STJ: ${err?.message || 'falha'}`);
  }

  // 3. Pautas futuras (STF e STJ)
  try {
    const pautas = await fetchUpcomingJudgments();
    for (const item of pautas) {
      const classified = classifyLegalDocument(
        item.title,
        item.summary || '',
        item.court || 'STF',
        [],
        '',
        item.sourceName
      );
      const id = `pauta-${crypto
        .createHash('sha1')
        .update(`${item.court}|${item.title}|${item.url}`)
        .digest('hex')
        .slice(0, 20)}`;

      await upsertJurisprudenceRecord({
        id,
        court: item.court || classified.court,
        kind: 'PAUTA',
        relevance: 'ALTA',
        sourceName: item.sourceName || `Pauta ${item.court || 'STF'}`,
        referenceCode: item.referenceCode || classified.referenceCode || '',
        area: classified.area,
        topics: classified.topics,
        title: item.title,
        summary: item.summary || item.title,
        fullContent: item.fullContent || item.summary || item.title,
        url: item.url || '',
        publishedAt: item.publishedAt || new Date().toISOString(),
        scheduledDate:
          extractScheduledDateHint(`${item.title} ${item.summary}`) || 'Em pauta',
        notifyEnabled: true,
      });

      stats.syncedPautas += 1;
      if (!existingPautas.has(id)) {
        stats.newPautaTitles.push(`[${item.court || classified.court}] ${item.title}`);
      }
    }
  } catch (err) {
    stats.errors.push(`Pautas: ${err?.message || 'falha'}`);
  }

  return stats;
}

function hydrateRow(row) {
  let topics = [];
  try {
    const parsed = JSON.parse(row.topicsJson || '[]');
    if (Array.isArray(parsed)) topics = parsed;
  } catch {
    topics = [];
  }

  const publishedYear = resolvePublishedYear(row.publishedAt, row.publishedYear, row.title);
  const fullContent = cleanLegacyReadableText(row.fullContent || '');
  const relevance =
    row.relevance === 'ALTA' || row.relevance === 'RELEVANTE'
      ? row.relevance
      : computeRelevance(row.kind, row.title, row.summary, row.sourceName);

  return {
    id: row.id,
    court: row.court,
    kind: row.kind,
    relevance,
    publishedYear,
    sourceName: row.sourceName || `${row.court} Oficial`,
    referenceCode: row.referenceCode || '',
    area: row.area,
    topics,
    title: row.title,
    summary: cleanLegacyReadableText(row.summary || '').replace(/\n+/g, ' '),
    fullContent,
    hasFullContent: fullContent.length >= 160 || row.kind === 'SUMULA_VINCULANTE' || row.kind === 'SUMULA',
    url: row.url || '',
    publishedAt: row.publishedAt,
    scheduledDate: row.scheduledDate || '',
    notifyEnabled: Number(row.notifyEnabled) === 1,
    isRead: Number(row.isRead) === 1,
    notes: row.notes || '',
  };
}

// GET /api/jurisprudence -> busca multi-token + filtro por ano, relevância, tribunal, área, conteúdo e tipo
router.get('/', async (req, res) => {
  try {
    await ensureSeedLibrary();
    await purgeJunkRecords();

    const {
      court = '',
      kind = '',
      source = '',
      area = '',
      topic = '',
      year = '',
      relevance = '',
      readStatus = '',
      q = '',
      limit = '400',
    } = req.query;

    const allRows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" ORDER BY COALESCE("publishedYear", 2000) DESC, "publishedAt" DESC LIMIT 3000`
    );
    const hydrated = allRows.map(hydrateRow);

    // Facetas globais (Anos, Áreas, Conteúdos e Contadores por Categoria)
    const areaCounts = {};
    const yearCounts = {};
    const topicSet = new Set();
    let stfCount = 0;
    let stjCount = 0;
    let tseCount = 0;
    let svCount = 0;
    let sumulaCount = 0;
    let precCount = 0;
    let decisaoCount = 0;
    let pautaCount = 0;
    let dodCount = 0;
    let altaCount = 0;

    hydrated.forEach((item) => {
      areaCounts[item.area] = (areaCounts[item.area] || 0) + 1;
      yearCounts[item.publishedYear] = (yearCounts[item.publishedYear] || 0) + 1;
      item.topics.forEach((t) => topicSet.add(t));

      if (item.court === 'STF') stfCount += 1;
      else if (item.court === 'STJ') stjCount += 1;
      else if (item.court === 'TSE') tseCount += 1;

      if (item.kind === 'SUMULA_VINCULANTE') svCount += 1;
      else if (item.kind === 'SUMULA') sumulaCount += 1;
      else if (item.kind === 'PRECEDENTE') precCount += 1;
      else if (item.kind === 'PAUTA') pautaCount += 1;
      else decisaoCount += 1;

      if (item.sourceName === 'Dizer o Direito') dodCount += 1;
      if (item.relevance === 'ALTA') altaCount += 1;
    });

    const upcomingAlerts = hydrated
      .filter((item) => item.kind === 'PAUTA' && !item.isRead)
      .slice(0, 6);

    const searchTokens = normalizeText(q)
      .split(/\s+/)
      .filter((tok) => tok.length >= 1);

    const filtered = hydrated.filter((item) => {
      if (court && item.court !== String(court).toUpperCase()) return false;
      if (kind && item.kind !== String(kind).toUpperCase()) return false;
      if (source && item.sourceName !== String(source)) return false;
      if (area && item.area !== String(area)) return false;
      if (topic && !item.topics.includes(String(topic))) return false;
      if (year && Number(item.publishedYear) !== Number(year)) return false;
      if (relevance && item.relevance !== String(relevance).toUpperCase()) return false;
      if (readStatus === 'read' && !item.isRead) return false;
      if (readStatus === 'unread' && item.isRead) return false;

      if (searchTokens.length > 0) {
        const hay = normalizeText(
          `${item.referenceCode} ${item.title} ${item.summary} ${item.fullContent.slice(0, 1800)} ${item.area} ${item.topics.join(' ')} ${item.court} ${item.publishedYear} ${item.sourceName} ${item.notes}`
        );
        if (!searchTokens.every((tok) => hay.includes(tok))) return false;
      }
      return true;
    });

    // Ordenação: Ano desc -> Relevância (ALTA primeiro) -> Data desc
    filtered.sort((a, b) => {
      if (b.publishedYear !== a.publishedYear) return b.publishedYear - a.publishedYear;
      if (a.relevance !== b.relevance) return a.relevance === 'ALTA' ? -1 : 1;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    const maxItems = Math.min(1200, Math.max(20, Number(limit) || 1000));

    res.json({
      items: filtered.slice(0, maxItems),
      totalMatched: filtered.length,
      upcomingAlerts,
      facets: {
        years: Object.entries(yearCounts)
          .map(([yr, count]) => ({ year: Number(yr), count }))
          .sort((a, b) => b.year - a.year),
        areas: Object.entries(areaCounts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count),
        topics: Array.from(topicSet).sort((a, b) => a.localeCompare(b)),
        totals: {
          all: hydrated.length,
          stf: stfCount,
          stj: stjCount,
          tse: tseCount,
          sumulaVinculante: svCount,
          sumula: sumulaCount,
          precedente: precCount,
          decisao: decisaoCount,
          pauta: pautaCount,
          dizerODireito: dodCount,
          altaRelevancia: altaCount,
        },
      },
    });
  } catch (err) {
    console.error('[Jurisprudence GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar o Mundo Direito.' });
  }
});

// POST /api/jurisprudence/sync -> sincroniza todas as fontes jurídicas sem lixo
router.post('/sync', async (_req, res) => {
  try {
    const stats = await syncAllLegalSources();
    res.json({ ok: true, ...stats });
  } catch (err) {
    console.error('[Jurisprudence Sync Error]', err);
    res.status(500).json({ error: 'Não foi possível sincronizar agora.' });
  }
});

// POST /api/jurisprudence/sync-sumulas -> sincroniza Súmulas Vinculantes (STF) + Súmulas Oficiais (STJ)
router.post('/sync-sumulas', async (_req, res) => {
  try {
    await ensureSeedLibrary();
    let stjCount = 0;
    let stfCount = 0;

    const [stjResult, stfResult] = await Promise.allSettled([
      fetchOfficialStjSumulas(),
      fetchOfficialStfSumulasVinculantes(),
    ]);

    if (stjResult.status === 'fulfilled') {
      for (const s of stjResult.value) {
        const classified = classifyLegalDocument(s.title, s.summary, 'STJ', [], s.areaHint || '', 'STJ Oficial');
        await upsertJurisprudenceRecord({
          ...s,
          kind: 'SUMULA',
          relevance: 'ALTA',
          area: classified.area,
          topics: classified.topics,
        });
        stjCount += 1;
      }
    }

    if (stfResult.status === 'fulfilled') {
      for (const s of stfResult.value) {
        const classified = classifyLegalDocument(s.title, s.summary, 'STF', [], '', 'STF Oficial');
        await upsertJurisprudenceRecord({
          ...s,
          kind: 'SUMULA_VINCULANTE',
          relevance: 'ALTA',
          area: classified.area,
          topics: classified.topics,
        });
        stfCount += 1;
      }
    }

    const totalRow = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) as total FROM "JurisprudenceItem" WHERE "kind" IN ('SUMULA_VINCULANTE', 'PRECEDENTE')`
    );

    res.json({
      ok: true,
      stfCount,
      stjCount,
      totalImported: stfCount + stjCount,
      totalLibraryCount: Number(totalRow?.[0]?.total || 0),
    });
  } catch (err) {
    console.error('[Sumulas Sync Error]', err);
    res.status(500).json({ error: 'Erro ao sincronizar súmulas oficiais.' });
  }
});

// GET /api/jurisprudence/:id/content -> lê e devolve teor limpo sem quebras no meio de frases
router.get('/:id/content', async (req, res) => {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" WHERE "id" = ?`,
      req.params.id
    );
    if (!rows?.[0]) return res.status(404).json({ error: 'Registro não encontrado.' });

    const item = hydrateRow(rows[0]);
    if (item.kind === 'SUMULA_VINCULANTE' || item.kind === 'SUMULA' || (item.fullContent && item.fullContent.length >= 350)) {
      if (!item.fullContent) item.fullContent = item.summary;
      return res.json(item);
    }

    if (item.url && /^https?:\/\//i.test(item.url)) {
      try {
        const extracted = await fetchPageReadableContent(item.url, 12000);
        if (extracted && extracted.length >= 160) {
          const cleaned = cleanLegacyReadableText(extracted);
          await prisma.$executeRawUnsafe(
            `UPDATE "JurisprudenceItem" SET "fullContent" = ? WHERE "id" = ?`,
            cleaned,
            item.id
          );
          item.fullContent = cleaned;
          item.hasFullContent = true;
        }
      } catch {
        // Mantém resumo salvo
      }
    }

    if (!item.fullContent) item.fullContent = item.summary;
    res.json(item);
  } catch (err) {
    console.error('[Jurisprudence Content Error]', err);
    res.status(500).json({ error: 'Erro ao obter teor completo.' });
  }
});

// POST /api/jurisprudence -> cadastro manual
router.post('/', async (req, res) => {
  try {
    const {
      court = 'STJ',
      kind = 'PRECEDENTE',
      relevance = 'ALTA',
      publishedYear = new Date().getFullYear(),
      referenceCode = '',
      area = '',
      topics = [],
      title = '',
      summary = '',
      fullContent = '',
      scheduledDate = '',
      url = '',
      notes = '',
    } = req.body || {};

    if (!String(title).trim()) {
      return res.status(400).json({ error: 'Informe o título.' });
    }

    const auto = classifyLegalDocument(title, `${summary} ${fullContent}`, court);
    const validKind = ['SUMULA_VINCULANTE', 'SUMULA', 'PRECEDENTE', 'DECISAO', 'PAUTA'].includes(
      String(kind).toUpperCase()
    )
      ? String(kind).toUpperCase()
      : 'PRECEDENTE';

    const yearNum = resolvePublishedYear(null, publishedYear, title);
    const id = `jur-custom-${crypto.randomBytes(6).toString('hex')}`;
    const publishedAt = new Date(`${yearNum}-06-15T12:00:00.000Z`).toISOString();
    const textBody = cleanLegacyReadableText(fullContent || summary || '');

    await prisma.$executeRawUnsafe(
      `INSERT INTO "JurisprudenceItem"
        ("id", "court", "kind", "sourceName", "referenceCode", "area", "topicsJson", "title", "summary", "fullContent", "url", "publishedAt", "publishedYear", "relevance", "scheduledDate", "notifyEnabled", "isRead", "notes")
       VALUES (?, ?, ?, 'Cadastro Manual', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      validKind === 'SUMULA_VINCULANTE' ? 'STF' : ['STF', 'STJ', 'TSE'].includes(String(court).toUpperCase()) ? String(court).toUpperCase() : 'STJ',
      validKind,
      String(referenceCode).trim(),
      String(area).trim() || auto.area,
      JSON.stringify(Array.isArray(topics) && topics.length > 0 ? topics : auto.topics),
      String(title).trim(),
      String(summary || textBody.slice(0, 420)).trim(),
      textBody,
      String(url).trim(),
      publishedAt,
      yearNum,
      String(relevance).toUpperCase() === 'RELEVANTE' ? 'RELEVANTE' : 'ALTA',
      String(scheduledDate || '').trim(),
      validKind === 'PAUTA' ? 1 : 0,
      String(notes).trim()
    );

    const createdRows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" WHERE "id" = ?`,
      id
    );
    res.status(201).json(hydrateRow(createdRows[0]));
  } catch (err) {
    console.error('[Jurisprudence POST Error]', err);
    res.status(500).json({ error: 'Erro ao salvar registro.' });
  }
});

// PATCH /api/jurisprudence/:id
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { isRead, notes, notifyEnabled, kind, relevance } = req.body || {};

    if (typeof isRead === 'boolean') {
      await prisma.$executeRawUnsafe(
        `UPDATE "JurisprudenceItem" SET "isRead" = ? WHERE "id" = ?`,
        isRead ? 1 : 0,
        id
      );
    }
    if (typeof notes === 'string') {
      await prisma.$executeRawUnsafe(
        `UPDATE "JurisprudenceItem" SET "notes" = ? WHERE "id" = ?`,
        notes,
        id
      );
    }
    if (typeof notifyEnabled === 'boolean') {
      await prisma.$executeRawUnsafe(
        `UPDATE "JurisprudenceItem" SET "notifyEnabled" = ? WHERE "id" = ?`,
        notifyEnabled ? 1 : 0,
        id
      );
    }
    if (kind && ['SUMULA_VINCULANTE', 'SUMULA', 'PRECEDENTE', 'DECISAO', 'PAUTA'].includes(String(kind).toUpperCase())) {
      await prisma.$executeRawUnsafe(
        `UPDATE "JurisprudenceItem" SET "kind" = ? WHERE "id" = ?`,
        String(kind).toUpperCase(),
        id
      );
    }
    if (relevance && ['ALTA', 'RELEVANTE'].includes(String(relevance).toUpperCase())) {
      await prisma.$executeRawUnsafe(
        `UPDATE "JurisprudenceItem" SET "relevance" = ? WHERE "id" = ?`,
        String(relevance).toUpperCase(),
        id
      );
    }

    const updated = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" WHERE "id" = ?`,
      id
    );
    if (!updated?.[0]) return res.status(404).json({ error: 'Registro não encontrado.' });
    res.json(hydrateRow(updated[0]));
  } catch (err) {
    console.error('[Jurisprudence PATCH Error]', err);
    res.status(500).json({ error: 'Erro ao atualizar registro.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await prisma.$executeRawUnsafe(`DELETE FROM "JurisprudenceItem" WHERE "id" = ?`, req.params.id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Erro ao excluir registro.' });
  }
});

export default router;
