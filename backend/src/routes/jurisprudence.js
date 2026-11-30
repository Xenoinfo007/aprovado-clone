import express from 'express';
import crypto from 'crypto';
import { prisma } from '../server.js';
import { fetchPageReadableContent, fetchRssFeed } from '../utils/rssHelper.js';
import {
  fetchDizerODireitoByAllAreas,
  fetchDizerODireitoSumulas,
  fetchOfficialStfSumulas,
  fetchOfficialStjSumulas,
  fetchTargetedCourtDecisions,
  fetchUpcomingJudgments,
  isInstitutionalNoise,
} from '../utils/officialCourtsScraper.js';

const router = express.Router();

const OFFICIAL_COURT_FEEDS = [
  {
    court: 'STF',
    sourceName: 'STF Oficial',
    url: 'https://noticias.stf.jus.br/feed/',
    fallbackUrl: 'https://portal.stf.jus.br/noticias/rss.asp',
  },
  {
    court: 'STJ',
    sourceName: 'STJ Oficial',
    url: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
    fallbackUrl: 'https://www.stj.jus.br/sites/portalp/SiteAssets/rss/noticias.xml',
  },
];

// Base inicial consolidada de Súmulas Oficiais (STF Vinculantes, STF e STJ) disponível offline desde o 1º acesso
const INITIAL_SUMULAS = [
  {
    id: 'sum-sv-5',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 5',
    area: 'Direito Administrativo',
    topics: ['Processo Administrativo Disciplinar', 'Ampla Defesa', 'Servidores Públicos'],
    title: 'Súmula Vinculante 5 do STF — Defesa técnica por advogado no PAD',
    summary:
      'A falta de defesa técnica por advogado no processo administrativo disciplinar não ofende a Constituição.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2008-05-07T12:00:00.000Z',
  },
  {
    id: 'sum-sv-10',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 10',
    area: 'Direito Constitucional',
    topics: ['Controle de Constitucionalidade', 'Cláusula de Reserva de Plenário'],
    title: 'Súmula Vinculante 10 do STF — Cláusula de reserva de plenário (art. 97 CF)',
    summary:
      'Viola a cláusula de reserva de plenário (CF, artigo 97) a decisão de órgão fracionário de tribunal que, embora não declare expressamente a inconstitucionalidade de lei ou ato normativo do Poder Público, afasta sua incidência, no todo ou em parte.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2008-06-18T12:00:00.000Z',
  },
  {
    id: 'sum-sv-11',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 11',
    area: 'Direito Processual Penal',
    topics: ['Uso de Algemas', 'Prisão Preventiva e Medidas Cautelares'],
    title: 'Súmula Vinculante 11 do STF — Uso excepcional de algemas',
    summary:
      'Só é lícito o uso de algemas em casos de resistência e de fundado receio de fuga ou de perigo à integridade física própria ou alheia, por parte do preso ou de terceiros, justificada a excepcionalidade por escrito, sob pena de responsabilidade disciplinar, civil e penal do agente ou da autoridade e de nulidade da prisão ou do ato processual a que se refere, sem prejuízo da responsabilidade civil do Estado.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2008-08-22T12:00:00.000Z',
  },
  {
    id: 'sum-sv-13',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 13',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos', 'Nepotismo'],
    title: 'Súmula Vinculante 13 do STF — Vedação ao nepotismo na Administração Pública',
    summary:
      'A nomeação de cônjuge, companheiro ou parente em linha reta, colateral ou por afinidade, até o terceiro grau, inclusive, da autoridade nomeante ou de servidor da mesma pessoa jurídica investido em cargo de direção, chefia ou assessoramento, para o exercício de cargo em comissão ou de confiança ou, ainda, de função gratificada na administração pública direta e indireta em qualquer dos poderes da União, dos Estados, do Distrito Federal e dos Municípios, compreendido o ajuste mediante designações recíprocas, viola a Constituição Federal.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2008-08-29T12:00:00.000Z',
  },
  {
    id: 'sum-sv-14',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 14',
    area: 'Direito Processual Penal',
    topics: ['Provas, Buscas e Nulidades', 'Direitos e Garantias Fundamentais'],
    title: 'Súmula Vinculante 14 do STF — Acesso do defensor aos elementos do inquérito policial',
    summary:
      'É direito do defensor, no interesse do representado, ter acesso amplo aos elementos de prova que, já documentados em procedimento investigatório realizado por órgão com competência de polícia judiciária, digam respeito ao exercício do direito de defesa.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2009-02-09T12:00:00.000Z',
  },
  {
    id: 'sum-sv-24',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 24',
    area: 'Direito Penal',
    topics: ['Tributos e Execução Fiscal', 'Crimes contra a Ordem Tributária'],
    title: 'Súmula Vinculante 24 do STF — Crime material contra a ordem tributária',
    summary:
      'Não se tipifica crime material contra a ordem tributária, previsto no art. 1º, incisos I a IV, da Lei nº 8.137/90, antes do lançamento definitivo do tributo.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2009-12-11T12:00:00.000Z',
  },
  {
    id: 'sum-sv-25',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 25',
    area: 'Direito Constitucional',
    topics: ['Direitos e Garantias Fundamentais', 'Prisão Civil'],
    title: 'Súmula Vinculante 25 do STF — Ilicitude da prisão civil de depositário infiel',
    summary:
      'É ilícita a prisão civil de depositário infiel, qualquer que seja a modalidade do depósito.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2009-12-23T12:00:00.000Z',
  },
  {
    id: 'sum-sv-43',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 43',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos'],
    title: 'Súmula Vinculante 43 do STF — Exigência de concurso público para provimento',
    summary:
      'É inconstitucional toda modalidade de provimento que propicie ao servidor investir-se, sem prévia aprovação em concurso público destinado ao seu provimento, em cargo que não integra a carreira na qual anteriormente investido.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2015-04-08T12:00:00.000Z',
  },
  {
    id: 'sum-sv-44',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 44',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos'],
    title: 'Súmula Vinculante 44 do STF — Exame psicotécnico em concurso público',
    summary:
      'Só por lei se pode sujeitar a exame psicotécnico a habilitação de candidato a cargo público.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2015-04-08T12:00:00.000Z',
  },
  {
    id: 'sum-sv-45',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 45',
    area: 'Direito Processual Penal',
    topics: ['Tribunal do Júri', 'Competência'],
    title: 'Súmula Vinculante 45 do STF — Competência do Tribunal do Júri vs foro estadual',
    summary:
      'A competência constitucional do Tribunal do Júri prevalece sobre o foro por prerrogativa de função estabelecido exclusivamente pela Constituição estadual.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2015-04-08T12:00:00.000Z',
  },
  {
    id: 'sum-sv-56',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 56',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula Vinculante 56 do STF — Falta de estabelecimento penal adequado',
    summary:
      'A falta de estabelecimento penal adequado não autoriza a manutenção do condenado em regime prisional mais gravoso, devendo-se observar, nessa hipótese, os parâmetros fixados no RE 641.320/RS.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2016-08-08T12:00:00.000Z',
  },
  {
    id: 'sum-stf-473',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula 473 STF',
    area: 'Direito Administrativo',
    topics: ['Atos e Responsabilidade do Estado'],
    title: 'Súmula 473 do STF — Poder de autotutela da Administração Pública',
    summary:
      'A administração pode anular seus próprios atos, quando eivados de vícios que os tornam ilegais, porque deles não se originam direitos; ou revogá-los, por motivo de conveniência ou oportunidade, respeitados os direitos adquiridos, e ressalvada, em todos os casos, a apreciação judicial.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumula',
    publishedAt: '1969-12-03T12:00:00.000Z',
  },
  {
    id: 'sum-stf-610',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula 610 STF',
    area: 'Direito Penal',
    topics: ['Crimes contra o Patrimônio'],
    title: 'Súmula 610 do STF — Consumação do crime de latrocínio',
    summary:
      'Há crime de latrocínio, quando o homicídio se consuma, ainda que não realize o agente a subtração de bens da vítima.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumula',
    publishedAt: '1984-10-17T12:00:00.000Z',
  },
  {
    id: 'sum-stf-711',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula 711 STF',
    area: 'Direito Penal',
    topics: ['Aplicação da Lei Penal', 'Crime Continuado e Permanente'],
    title: 'Súmula 711 do STF — Lei penal mais grave em crime continuado ou permanente',
    summary:
      'A lei penal mais grave aplica-se ao crime continuado ou ao crime permanente, se a sua vigência é anterior à cessação da continuidade ou da permanência.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumula',
    publishedAt: '2003-09-24T12:00:00.000Z',
  },
  {
    id: 'sum-stj-231',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 231 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula 231 do STJ — Circunstância atenuante e mínimo legal da pena',
    summary:
      'A incidência da circunstância atenuante não pode conduzir à redução da pena abaixo do mínimo legal.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '1999-10-15T12:00:00.000Z',
  },
  {
    id: 'sum-stj-444',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 444 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal', 'Direitos e Garantias Fundamentais'],
    title: 'Súmula 444 do STJ — Inquéritos e ações em curso na pena-base',
    summary:
      'É vedada a utilização de inquéritos policiais e ações penais em curso para agravar a pena-base.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2010-05-13T12:00:00.000Z',
  },
  {
    id: 'sum-stj-500',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 500 STJ',
    area: 'Direito Penal',
    topics: ['ECA / Criança e Adolescente'],
    title: 'Súmula 500 do STJ — Natureza formal do crime de corrupção de menores',
    summary:
      'A configuração do crime do art. 244-B do ECA independe da prova da efetiva corrupção do menor, por se tratar de delito formal.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2013-10-28T12:00:00.000Z',
  },
  {
    id: 'sum-stj-545',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 545 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula 545 do STJ — Atenuante da confissão espontânea',
    summary:
      'Quando a confissão for utilizada para a formação do convencimento do julgador, o réu fará jus à atenuante prevista no art. 65, III, d, do Código Penal.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2015-10-19T12:00:00.000Z',
  },
  {
    id: 'sum-stj-582',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 582 STJ',
    area: 'Direito Penal',
    topics: ['Crimes contra o Patrimônio'],
    title: 'Súmula 582 do STJ — Consumação do crime de roubo (Teoria da Amotio)',
    summary:
      'Consuma-se o crime de roubo com a inversão da posse do bem mediante emprego de violência ou grave ameaça, ainda que por breve tempo e em seguida à perseguição imediata ao agente e recuperação da coisa roubada, sendo prescindível a posse mansa e pacífica ou desvigiada.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2016-09-19T12:00:00.000Z',
  },
  {
    id: 'sum-stj-588',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 588 STJ',
    area: 'Direito Penal',
    topics: ['Violência Doméstica / Maria da Penha'],
    title: 'Súmula 588 do STJ — Vedação à substituição de pena na violência doméstica',
    summary:
      'A prática de crime ou contravenção penal contra a mulher com violência ou grave ameaça no ambiente doméstico impossibilita a substituição da pena privativa de liberdade por restritiva de direitos.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2017-09-18T12:00:00.000Z',
  },
  {
    id: 'sum-stj-599',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 599 STJ',
    area: 'Direito Penal',
    topics: ['Crimes contra o Patrimônio', 'Atos e Responsabilidade do Estado'],
    title: 'Súmula 599 do STJ — Inaplicabilidade da insignificância contra a Administração Pública',
    summary:
      'O princípio da insignificância é inaplicável aos crimes contra a administração pública.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2017-11-27T12:00:00.000Z',
  },
  {
    id: 'sum-stj-636',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 636 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula 636 do STJ — Folha de antecedentes criminais',
    summary:
      'A folha de antecedentes criminais é documento suficiente a comprovar os maus antecedentes e a reincidência.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2019-06-27T12:00:00.000Z',
  },
  {
    id: 'sum-stj-650',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 650 STJ',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos'],
    title: 'Súmula 650 do STJ — Pena de demissão vinculada no PAD (art. 132 da Lei 8.112/90)',
    summary:
      'A autoridade administrativa não dispõe de discricionariedade para aplicar ao servidor pena diversa de demissão quando caracterizadas as hipóteses previstas no artigo 132 da Lei nº 8.112/1990.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2021-09-27T12:00:00.000Z',
  },
  {
    id: 'sum-stj-667',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 667 STJ',
    area: 'Direito Processual Penal',
    topics: ['Provas, Buscas e Nulidades'],
    title: 'Súmula 667 do STJ — Suspensão condicional do processo e trancamento por atipicidade',
    summary:
      'Eventual aceitação de proposta de suspensão condicional do processo não prejudica a análise do pedido de trancamento da ação penal quando evidente a atipicidade da conduta.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2024-04-15T12:00:00.000Z',
  },
  {
    id: 'sum-stj-385',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 385 STJ',
    area: 'Direito Civil',
    topics: ['Responsabilidade Civil e Danos Morais'],
    title: 'Súmula 385 do STJ — Inscrição irregular em cadastro de inadimplentes',
    summary:
      'Da anotação irregular em cadastro de proteção ao crédito, não cabe indenização por dano moral, quando preexistente legítima inscrição, ressalvado o direito ao cancelamento.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2009-05-05T12:00:00.000Z',
  },
  {
    id: 'sum-stj-479',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 479 STJ',
    area: 'Direito do Consumidor',
    topics: ['Contratos, Bancos e Consumidor'],
    title: 'Súmula 479 do STJ — Responsabilidade objetiva dos bancos por fraudes',
    summary:
      'As instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno relativo a fraudes e delitos praticados por terceiros no âmbito de operações bancárias.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2012-08-01T12:00:00.000Z',
  },
  {
    id: 'sum-sv-3',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 3',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos', 'Direitos e Garantias Fundamentais'],
    title: 'Súmula Vinculante 3 do STF — Contraditório e ampla defesa no TCU',
    summary:
      'Nos processos perante o Tribunal de Contas da União asseguram-se o contraditório e a ampla defesa quando da decisão puder resultar anulação ou revogação de ato administrativo que beneficie o interessado, excetuada a apreciação da legalidade do ato de concessão inicial de aposentadoria, reforma e pensão.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2007-06-06T12:00:00.000Z',
  },
  {
    id: 'sum-sv-8',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 8',
    area: 'Direito Tributário',
    topics: ['Tributos e Execução Fiscal', 'Previdência e Benefícios (INSS)'],
    title: 'Súmula Vinculante 8 do STF — Inconstitucionalidade dos prazos decenais de prescrição previdenciária',
    summary:
      'São inconstitucionais o parágrafo único do artigo 5º do Decreto-Lei nº 1.569/1977 e os artigos 45 e 46 da Lei nº 8.212/1991, que tratam de prescrição e decadência de crédito tributário.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2008-06-20T12:00:00.000Z',
  },
  {
    id: 'sum-sv-21',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 21',
    area: 'Direito Administrativo',
    topics: ['Atos e Responsabilidade do Estado', 'Direitos e Garantias Fundamentais'],
    title: 'Súmula Vinculante 21 do STF — Inconstitucionalidade de depósito prévio em recurso administrativo',
    summary:
      'É inconstitucional a exigência de depósito ou arrolamento prévios de dinheiro ou bens para admissibilidade de recurso administrativo.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2009-11-10T12:00:00.000Z',
  },
  {
    id: 'sum-sv-26',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 26',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula Vinculante 26 do STF — Progressão de regime em crimes hediondos e exame criminológico',
    summary:
      'Para efeito de progressão de regime no cumprimento de pena por crime hediondo, ou equiparado, o juízo da execução observará a inconstitucionalidade do art. 2º da Lei nº 8.072, de 25 de julho de 1990, sem prejuízo de avaliar se o condenado preenche, ou não, os requisitos objetivos e subjetivos do benefício, podendo determinar, para tal fim, de modo fundamentado, a realização de exame criminológico.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2009-12-23T12:00:00.000Z',
  },
  {
    id: 'sum-sv-37',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 37',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos'],
    title: 'Súmula Vinculante 37 do STF — Vedação ao Judiciário aumentar vencimentos por isonomia',
    summary:
      'Não cabe ao Poder Judiciário, que não tem função legislativa, aumentar vencimentos de servidores públicos sob o fundamento de isonomia.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2014-10-24T12:00:00.000Z',
  },
  {
    id: 'sum-sv-52',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 52',
    area: 'Direito Tributário',
    topics: ['Tributos e Execução Fiscal'],
    title: 'Súmula Vinculante 52 do STF — Imunidade de IPTU para imóveis alugados de entidades assistenciais',
    summary:
      'Ainda quando alugado a terceiros, permanece imune ao IPTU o imóvel pertencente a qualquer das entidades referidas pelo art. 150, VI, c, da Constituição Federal, desde que o valor dos aluguéis seja aplicado nas atividades para as quais tais entidades foram constituídas.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2015-06-23T12:00:00.000Z',
  },
  {
    id: 'sum-sv-59',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 59',
    area: 'Direito Penal',
    topics: ['Tráfico e Lei de Drogas', 'Dosimetria e Execução Penal'],
    title: 'Súmula Vinculante 59 do STF — Regime aberto e substituição de pena no tráfico privilegiado',
    summary:
      'É impositiva a fixação do regime aberto e a substituição da pena privativa de liberdade por restritiva de direitos quando reconhecida a figura do tráfico privilegiado (art. 33, § 4º, da Lei 11.343/2006) e ausentes vetores negativos na primeira fase da dosimetria (art. 59 do CP), observados os requisitos do art. 33, § 2º, alínea c, e do art. 44, ambos do Código Penal.',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2023-10-25T12:00:00.000Z',
  },
  {
    id: 'sum-sv-60',
    court: 'STF',
    kind: 'SUMULA',
    sourceName: 'STF Oficial',
    referenceCode: 'Súmula Vinculante 60',
    area: 'Direito Constitucional',
    topics: ['Direitos e Garantias Fundamentais'],
    title: 'Súmula Vinculante 60 do STF — Fornecimento judicial de medicamentos fora do SUS (Tema 1234)',
    summary:
      'O pedido e a análise administrativos de fármacos na rede pública de saúde, a judicialização do caso, bem ainda seus desdobramentos (administrativos e jurisdicionais), devem observar os termos dos 3 (três) acordos interfederativos (e seus fluxos) homologados pelo Supremo Tribunal Federal, em governança judicial colaborativa, no tema 1.234 da sistemática da repercussão geral (RE 1.366.243).',
    url: 'https://portal.stf.jus.br/textos/verTexto.asp?servico=jurisprudenciaSumulaVinculante',
    publishedAt: '2024-09-25T12:00:00.000Z',
  },
  {
    id: 'sum-stj-297',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 297 STJ',
    area: 'Direito do Consumidor',
    topics: ['Contratos, Bancos e Consumidor'],
    title: 'Súmula 297 do STJ — Aplicação do CDC às instituições financeiras',
    summary:
      'O Código de Defesa do Consumidor é aplicável às instituições financeiras.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2004-09-09T12:00:00.000Z',
  },
  {
    id: 'sum-stj-309',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 309 STJ',
    area: 'Direito Civil',
    topics: ['Família e Sucessões'],
    title: 'Súmula 309 do STJ — Prisão civil por débito alimentar (3 prestações anteriores)',
    summary:
      'O débito alimentar que autoriza a prisão civil do alimentante é o que compreende as três prestações anteriores ao ajuizamento da execução e as que se vencerem no curso do processo.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2006-03-08T12:00:00.000Z',
  },
  {
    id: 'sum-stj-364',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 364 STJ',
    area: 'Direito Civil',
    topics: ['Família e Sucessões', 'Recursos, Honorários e Execução Civil'],
    title: 'Súmula 364 do STJ — Impenhorabilidade do bem de família de pessoa solteira',
    summary:
      'O conceito de impenhorabilidade de bem de família abrange também o imóvel pertencente a pessoas solteiras, separadas e viúvas.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2008-11-03T12:00:00.000Z',
  },
  {
    id: 'sum-stj-436',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 436 STJ',
    area: 'Direito Tributário',
    topics: ['Tributos e Execução Fiscal'],
    title: 'Súmula 436 do STJ — Constituição do crédito tributário por declaração do contribuinte',
    summary:
      'A entrega de declaração pelo contribuinte reconhecendo débito fiscal constitui o crédito tributário, dispensada qualquer outra providência por parte do fisco.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2010-05-13T12:00:00.000Z',
  },
  {
    id: 'sum-stj-518',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 518 STJ',
    area: 'Direito Processual Civil',
    topics: ['Recursos, Honorários e Execução Civil'],
    title: 'Súmula 518 do STJ — Conceito de lei federal para fins de Recurso Especial',
    summary:
      'Para fins do art. 105, III, a, da Constituição Federal, não é cabível recurso especial fundado em alegada violação de enunciado de súmula.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2015-03-02T12:00:00.000Z',
  },
  {
    id: 'sum-stj-534',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 534 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula 534 do STJ — Falta grave e interrupção do prazo para progressão de regime',
    summary:
      'A prática de falta grave interrompe a contagem do prazo para a progressão de regime de cumprimento de pena, o qual se reinicia a partir do cometimento dessa infração.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2015-06-15T12:00:00.000Z',
  },
  {
    id: 'sum-stj-593',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 593 STJ',
    area: 'Direito Penal',
    topics: ['ECA / Criança e Adolescente'],
    title: 'Súmula 593 do STJ — Estupro de vulnerável e irrelevância do consentimento da vítima',
    summary:
      'O crime de estupro de vulnerável se configura com a conjunção carnal ou prática de ato libidinoso com menor de 14 anos, sendo irrelevante eventual consentimento da vítima para a prática do ato, sua experiência sexual anterior ou existência de relacionamento amoroso com o agente.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2017-11-06T12:00:00.000Z',
  },
  {
    id: 'sum-stj-600',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 600 STJ',
    area: 'Direito Penal',
    topics: ['Violência Doméstica / Maria da Penha'],
    title: 'Súmula 600 do STJ — Desnecessidade de coabitação na Lei Maria da Penha',
    summary:
      'Para a configuração da violência doméstica e familiar prevista no artigo 5º da Lei n. 11.340/2006 (Lei Maria da Penha) não se exige a coabitação entre autor e vítima.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2017-11-27T12:00:00.000Z',
  },
  {
    id: 'sum-stj-611',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 611 STJ',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos'],
    title: 'Súmula 611 do STJ — Instauração de PAD a partir de denúncia anônima',
    summary:
      'Desde que devidamente motivada e com amparo em investigação ou sindicância, é permitida a instauração de processo administrativo disciplinar com base em denúncia anônima, em face do poder-dever de autotutela imposto à Administração.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2018-05-14T12:00:00.000Z',
  },
  {
    id: 'sum-stj-623',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 623 STJ',
    area: 'Direito Ambiental',
    topics: ['Atos e Responsabilidade do Estado'],
    title: 'Súmula 623 do STJ — Natureza propter rem das obrigações ambientais',
    summary:
      'As obrigações ambientais possuem natureza propter rem, sendo admissível cobrá-las do proprietário ou possuidor atual e/ou dos anteriores, à escolha do credor.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2018-12-17T12:00:00.000Z',
  },
  {
    id: 'sum-stj-634',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 634 STJ',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos e Concursos'],
    title: 'Súmula 634 do STJ — Improbidade administrativa e indisponibilidade de bens',
    summary:
      'Ao particular aplica-se o mesmo regime prescricional previsto na Lei de Improbidade Administrativa para o agente público.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2019-06-12T12:00:00.000Z',
  },
  {
    id: 'sum-stj-643',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 643 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria e Execução Penal'],
    title: 'Súmula 643 do STJ — Execução de pena restritiva de direitos exige trânsito em julgado',
    summary:
      'A execução da pena restritiva de direitos depende do trânsito em julgado da condenação.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2021-02-01T12:00:00.000Z',
  },
  {
    id: 'sum-stj-655',
    court: 'STJ',
    kind: 'SUMULA',
    sourceName: 'STJ Oficial',
    referenceCode: 'Súmula 655 STJ',
    area: 'Direito Civil',
    topics: ['Família e Sucessões'],
    title: 'Súmula 655 do STJ — Regime da separação obrigatória de bens e esforço comum',
    summary:
      'Aplica-se à união estável contraída por septuagenário o regime da separação obrigatória de bens, comunicando-se os adquiridos na constância, quando comprovado o esforço comum.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2022-05-30T12:00:00.000Z',
  },
];

const AREA_RULES = [
  {
    area: 'Direito Processual Penal',
    keywords: [
      'habeas corpus',
      'prisao preventiva',
      'prisao temporaria',
      'prisao em flagrante',
      'inquerito policial',
      'busca e apreensao',
      'interceptacao telefonica',
      'tribunal do juri',
      'juri',
      'nulidade processual',
      'cadeia de custodia',
      'acordo de nao persecucao',
      'anpp',
      'audiencia de custodia',
      'juiz das garantias',
      'competencia criminal',
      'revisao criminal',
      'acao penal',
      'processo penal',
      'cpp',
      'pronuncia',
      'denuncia',
      'reconhecimento fotografico',
      'reconhecimento pessoal',
      'ingresso em domicilio',
      'suspensao condicional do processo',
    ],
  },
  {
    area: 'Direito Penal',
    keywords: [
      'homicidio',
      'furto',
      'roubo',
      'latrocinio',
      'estelionato',
      'trafico de drogas',
      'lei de drogas',
      'dosimetria',
      'pena base',
      'reincidencia',
      'insignificancia',
      'crime hediondo',
      'execucao penal',
      'progressao de regime',
      'livramento condicional',
      'maria da penha',
      'violencia domestica',
      'feminicidio',
      'estupro',
      'peculato',
      'corrupcao',
      'lavagem de dinheiro',
      'organizacao criminosa',
      'porte de arma',
      'desarmamento',
      'codigo penal',
      'prescricao penal',
      'extincao da punibilidade',
      'indulto',
      'remicao',
      'atenuante',
      'agravante',
      'crime',
    ],
  },
  {
    area: 'Direito Administrativo',
    keywords: [
      'servidor publico',
      'servidores publicos',
      'concurso publico',
      'improbidade administrativa',
      'licitacao',
      'licitacoes',
      'contrato administrativo',
      'ato administrativo',
      'pad',
      'processo administrativo disciplinar',
      'demissao',
      'nepotismo',
      'desapropriacao',
      'responsabilidade civil do estado',
      'agencia reguladora',
      'concessao de servico',
      'poder de policia',
      'administracao publica',
      'tombamento',
      'servidor',
      'cargo publico',
    ],
  },
  {
    area: 'Direito Constitucional',
    keywords: [
      'adi',
      'adc',
      'adpf',
      'inconstitucionalidade',
      'constitucionalidade',
      'repercussao geral',
      'constituicao federal',
      'direitos fundamentais',
      'liberdade de expressao',
      'separacao dos poderes',
      'federalismo',
      'competencia legislativa',
      'mandado de seguranca',
      'mandado de injuncao',
      'habeas data',
      'acao popular',
      'clausula petrea',
      'emenda constitucional',
      'estado democratico',
      'foro por prerrogativa',
      'imunidade parlamentar',
      'reserva de plenario',
    ],
  },
  {
    area: 'Direito Tributário',
    keywords: [
      'tributo',
      'tributario',
      'imposto',
      'icms',
      'iss',
      'iptu',
      'ipva',
      'itbi',
      'irpf',
      'irpj',
      'pis',
      'cofins',
      'csll',
      'execucao fiscal',
      'fisco',
      'receita federal',
      'contribuicao social',
      'imunidade tributaria',
      'isencao fiscal',
      'lancamento tributario',
      'ctn',
      'credito tributario',
    ],
  },
  {
    area: 'Direito Processual Civil',
    keywords: [
      'cpc',
      'processo civil',
      'recurso especial',
      'recurso extraordinario',
      'agravo de instrumento',
      'embargos de declaracao',
      'acao rescisoria',
      'cumprimento de sentenca',
      'penhora',
      'honorarios advocaticios',
      'honorarios sucumbenciais',
      'coisa julgada',
      'tutela de urgencia',
      'justica gratuita',
      'prescricao intercorrente',
      'litisconsorcio',
      'acao civil publica',
      'desconsideracao da personalidade',
    ],
  },
  {
    area: 'Direito do Consumidor',
    keywords: [
      'consumidor',
      'cdc',
      'plano de saude',
      'planos de saude',
      'companhia aerea',
      'voo cancelado',
      'instituicao financeira',
      'fraude bancaria',
      'negativacao indevida',
      'spc',
      'serasa',
      'cartao de credito',
      'emprestimo consignado',
    ],
  },
  {
    area: 'Direito Civil',
    keywords: [
      'dano moral',
      'danos morais',
      'indenizacao',
      'responsabilidade civil',
      'contrato',
      'aluguel',
      'locacao',
      'imovel',
      'usucapiao',
      'condominio',
      'divorcio',
      'alimentos',
      'pensao alimenticia',
      'guarda compartilhada',
      'uniao estavel',
      'inventario',
      'heranca',
      'testamento',
      'sucessao',
      'posse',
      'propriedade',
      'codigo civil',
    ],
  },
  {
    area: 'Direito do Trabalho',
    keywords: [
      'trabalhista',
      'clt',
      'vinculo empregaticio',
      'terceirizacao',
      'fgts',
      'salario',
      'sindicato',
      'greve',
      'jornada de trabalho',
      'horas extras',
      'pejotizacao',
    ],
  },
  {
    area: 'Direito Previdenciário',
    keywords: [
      'inss',
      'aposentadoria',
      'previdenciario',
      'previdencia',
      'bpc',
      'loas',
      'auxilio doenca',
      'pensao por morte',
      'beneficio previdenciario',
    ],
  },
  {
    area: 'Direito Empresarial',
    keywords: [
      'falencia',
      'recuperacao judicial',
      'sociedade anonima',
      'sociedade limitada',
      'titulo de credito',
      'duplicata',
      'cheque',
      'propriedade industrial',
      'marca',
      'patente',
    ],
  },
  {
    area: 'Direito Ambiental',
    keywords: [
      'ambiental',
      'meio ambiente',
      'desmatamento',
      'ibama',
      'area de preservacao',
      'codigo florestal',
      'crime ambiental',
    ],
  },
  {
    area: 'Direito Eleitoral',
    keywords: [
      'eleitoral',
      'tse',
      'eleicoes',
      'inelegibilidade',
      'ficha limpa',
      'partido politico',
      'campanha eleitoral',
    ],
  },
];

const TOPIC_RULES = [
  { topic: 'Prisão Preventiva e Medidas Cautelares', keywords: ['prisao preventiva', 'cautelar', 'audiencia de custodia', 'flagrante', 'habeas corpus', 'algemas'] },
  { topic: 'Provas, Buscas e Nulidades', keywords: ['busca e apreensao', 'domicilio', 'interceptacao', 'cadeia de custodia', 'reconhecimento', 'prova ilicita', 'nulidade', 'inquerito'] },
  { topic: 'Dosimetria e Execução Penal', keywords: ['dosimetria', 'pena base', 'atenuante', 'reincidencia', 'execucao penal', 'progressao de regime', 'remicao', 'indulto', 'regime prisional'] },
  { topic: 'Tráfico e Lei de Drogas', keywords: ['trafico', 'drogas', 'entorpecente', 'trafico privilegiado'] },
  { topic: 'Crimes contra o Patrimônio', keywords: ['furto', 'roubo', 'latrocinio', 'estelionato', 'apropriacao indebita', 'insignificancia'] },
  { topic: 'Violência Doméstica / Maria da Penha', keywords: ['maria da penha', 'violencia domestica', 'feminicidio', 'medida protetiva'] },
  { topic: 'Tribunal do Júri', keywords: ['tribunal do juri', 'juri', 'pronuncia', 'homicidio'] },
  { topic: 'Improbidade Administrativa', keywords: ['improbidade', 'ato de improbidade', 'enriquecimento ilicito'] },
  { topic: 'Servidores Públicos e Concursos', keywords: ['servidor', 'concurso publico', 'pad', 'demissao', 'nepotismo', 'cargo em comissao', 'psicotecnico'] },
  { topic: 'Licitações e Contratos Públicos', keywords: ['licitacao', 'licitacoes', 'contrato administrativo', 'concessao'] },
  { topic: 'Atos e Responsabilidade do Estado', keywords: ['ato administrativo', 'autotutela', 'responsabilidade civil do estado', 'desapropriacao'] },
  { topic: 'Controle de Constitucionalidade', keywords: ['adi', 'adc', 'adpf', 'inconstitucional', 'constitucionalidade', 'repercussao geral', 'reserva de plenario'] },
  { topic: 'Direitos e Garantias Fundamentais', keywords: ['direitos fundamentais', 'liberdade de expressao', 'privacidade', 'lgpd', 'ampla defesa', 'presuncao de inocencia', 'depositario infiel'] },
  { topic: 'Responsabilidade Civil e Danos Morais', keywords: ['dano moral', 'danos morais', 'indenizacao', 'responsabilidade civil'] },
  { topic: 'Família e Sucessões', keywords: ['alimentos', 'pensao alimenticia', 'divorcio', 'guarda', 'uniao estavel', 'inventario', 'heranca'] },
  { topic: 'Contratos, Bancos e Consumidor', keywords: ['consumidor', 'cdc', 'plano de saude', 'banco', 'fraude', 'contrato', 'locacao', 'imovel'] },
  { topic: 'Tributos e Execução Fiscal', keywords: ['icms', 'iss', 'iptu', 'irpf', 'pis', 'cofins', 'tributo', 'execucao fiscal', 'imposto', 'lancamento'] },
  { topic: 'Recursos, Honorários e Execução Civil', keywords: ['honorarios', 'penhora', 'cumprimento de sentenca', 'recurso especial', 'recurso extraordinario', 'coisa julgada', 'justica gratuita'] },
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
  return /\b(pauta|vai julgar|julgara|julga nesta|julga hoje|julga amanha|retoma julgamento|comeca a julgar|em pauta|proxima sessao|sessao plenaria|tema repetitivo afetado|afeta recurso|definira se|vai decidir)\b/.test(
    norm
  );
}

function extractScheduledDateHint(text) {
  const str = String(text || '');
  const br = /\b(\d{2}\/\d{2}\/\d{4})\b/.exec(str);
  if (br) return br[1];
  const dayMonth = /\b(\d{1,2}\s+de\s+(?:janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))\b/i.exec(
    str
  );
  if (dayMonth) return dayMonth[1];
  const wd = /\b(nesta\s+(?:segunda|ter[cç]a|quarta|quinta|sexta)(?:-feira)?|hoje|amanh[ãa]|pr[oó]xima\s+sess[ãa]o)\b/i.exec(
    str
  );
  if (wd) return wd[1];
  return '';
}

function classifyLegalDocument(title, summary, defaultCourt = 'STJ', extraCategories = [], areaHint = '') {
  const combinedText = `${title} ${summary} ${areaHint} ${(extraCategories || []).join(' ')}`;
  const norm = ` ${normalizeText(combinedText)} `;

  // 1. Tribunal
  let court = defaultCourt;
  if (court === 'AUTO') {
    const hasStf = /\bstf\b|supremo tribunal federal|sumula vinculante|\badi\b|\badpf\b|repercussao geral|info\s*\d{4}/i.test(
      norm
    );
    const hasStj = /\bstj\b|superior tribunal de justica|recurso especial|tema repetitivo|\bresp\b|info\s*[789]\d{2}/i.test(
      norm
    );
    if (hasStf && !hasStj) court = 'STF';
    else if (hasStj) court = 'STJ';
    else court = 'STJ';
  }

  // 2. Tipo: SUMULA vs PAUTA vs DECISAO
  let kind = 'DECISAO';
  if (/\bsumula\b|enunciado de sumula|sumula vinculante/.test(norm)) {
    kind = 'SUMULA';
  } else if (isUpcomingJudgmentText(title, summary)) {
    kind = 'PAUTA';
  }

  // 3. Código de referência (Informativo, Súmula, Processo, Tema)
  let referenceCode = '';
  const refMatch =
    /\b(Informativo\s+n?[º°.]?\s*\d+(?:\s*(?:do\s*)?(?:STF|STJ))?|S[úu]mula\s+Vinculante\s+n?[º°.]?\s*\d+|S[úu]mula\s+n?[º°.]?\s*\d+|(?:ADI|ADC|ADPF|RE|ARE|HC|RHC|REsp|AREsp|EREsp|RMS|MS|Tema)\s+n?[º°.]?\s*[\d.]+)\b/i.exec(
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
      kind === 'SUMULA'
        ? 'Enunciado Sumular'
        : kind === 'PAUTA'
        ? 'Pauta de Julgamento'
        : 'Julgado Recente'
    );
  }

  return {
    court,
    kind,
    referenceCode,
    area: bestArea,
    topics,
    scheduledDate: kind === 'PAUTA' ? extractScheduledDateHint(`${title} ${summary}`) : '',
  };
}

async function ensureSeedSumulas() {
  for (const item of INITIAL_SUMULAS) {
    const fullContent = `${item.referenceCode.toUpperCase()} (${item.court})\n\nENUNCIADO OFICIAL:\n${item.summary}`;
    await prisma.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "JurisprudenceItem"
        ("id", "court", "kind", "sourceName", "referenceCode", "area", "topicsJson", "title", "summary", "fullContent", "url", "publishedAt", "scheduledDate", "notifyEnabled", "isRead", "notes")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, 0, '')`,
      item.id,
      item.court,
      item.kind,
      item.sourceName || `${item.court} Oficial`,
      item.referenceCode,
      item.area,
      JSON.stringify(item.topics),
      item.title,
      item.summary,
      fullContent,
      item.url,
      item.publishedAt
    );
  }

  // Garante que itens antigos da base já tenham fullContent preenchido com o enunciado
  await prisma.$executeRawUnsafe(`
    UPDATE "JurisprudenceItem"
    SET "fullContent" = COALESCE(NULLIF("fullContent", ''), "summary"),
        "sourceName" = CASE WHEN COALESCE("sourceName", '') = '' THEN "court" || ' Oficial' ELSE "sourceName" END
    WHERE "kind" = 'SUMULA' AND COALESCE("fullContent", '') = ''
  `);
}

async function upsertJurisprudenceRecord(rec) {
  await prisma.$executeRawUnsafe(
    `INSERT INTO "JurisprudenceItem"
      ("id", "court", "kind", "sourceName", "referenceCode", "area", "topicsJson", "title", "summary", "fullContent", "url", "publishedAt", "scheduledDate", "notifyEnabled", "isRead", "notes")
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '')
     ON CONFLICT("id") DO UPDATE SET
       "title" = excluded."title",
       "summary" = CASE WHEN excluded."summary" != '' THEN excluded."summary" ELSE "JurisprudenceItem"."summary" END,
       "fullContent" = CASE WHEN length(excluded."fullContent") > length(COALESCE("JurisprudenceItem"."fullContent", '')) THEN excluded."fullContent" ELSE "JurisprudenceItem"."fullContent" END,
       "sourceName" = CASE WHEN excluded."sourceName" != '' THEN excluded."sourceName" ELSE "JurisprudenceItem"."sourceName" END,
       "area" = excluded."area",
       "topicsJson" = excluded."topicsJson",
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
    rec.fullContent || '',
    rec.url || '',
    rec.publishedAt || new Date().toISOString(),
    rec.scheduledDate || '',
    rec.notifyEnabled ? 1 : 0
  );
}

async function purgeInstitutionalJunk() {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT "id", "title", "summary" FROM "JurisprudenceItem" WHERE "kind" != 'SUMULA'`
  );
  for (const row of rows) {
    if (isInstitutionalNoise(row.title || '', row.summary || '')) {
      await prisma.$executeRawUnsafe(`DELETE FROM "JurisprudenceItem" WHERE "id" = ?`, row.id);
    }
  }
}

async function syncDecisionsPautasAndDizerODireito() {
  await ensureSeedSumulas();
  await purgeInstitutionalJunk();

  const stats = {
    syncedDecisions: 0,
    syncedDizerODireito: 0,
    syncedPautas: 0,
    newPautaTitles: [],
    errors: [],
  };

  const existingPautas = new Set(
    (
      await prisma.$queryRawUnsafe(`SELECT "id" FROM "JurisprudenceItem" WHERE "kind" = 'PAUTA'`)
    ).map((r) => r.id)
  );

  // 1. Dizer o Direito em TODAS as áreas do Direito (traz decisões STF/STJ com texto integral comentado)
  try {
    const dodItems = await fetchDizerODireitoByAllAreas(10);
    for (const item of dodItems) {
      if (isInstitutionalNoise(item.title, item.summary)) continue;

      const classified = classifyLegalDocument(
        item.title,
        `${item.summary} ${(item.fullContent || '').slice(0, 700)}`,
        'AUTO',
        item.categories || [],
        item.areaHint || ''
      );

      const finalArea = item.areaHint || classified.area;
      const id = `dod-${crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 20)}`;
      await upsertJurisprudenceRecord({
        id,
        court: classified.court,
        kind: classified.kind === 'PAUTA' ? 'DECISAO' : classified.kind,
        sourceName: 'Dizer o Direito',
        referenceCode: classified.referenceCode || 'Dizer o Direito',
        area: finalArea,
        topics: classified.topics,
        title: item.title,
        summary: item.summary || (item.fullContent || '').slice(0, 420),
        fullContent: item.fullContent || item.summary || '',
        url: item.url,
        publishedAt: item.publishedAt,
        scheduledDate: '',
        notifyEnabled: false,
      });
      stats.syncedDizerODireito += 1;
    }
  } catch (err) {
    stats.errors.push(`Dizer o Direito: ${err?.message || 'falha de conexão'}`);
  }

  // 2. Decisões reais filtradas do STF e STJ (sem notícias institucionais/eventos/golpes)
  try {
    const courtDecisions = await fetchTargetedCourtDecisions();
    for (let i = 0; i < courtDecisions.length; i += 1) {
      const item = courtDecisions[i];
      let fullContent = item.fullContent || '';

      // Extrai teor completo das 10 decisões oficiais mais recentes
      if (fullContent.length < 260 && i < 10 && !item.url.includes('news.google.com')) {
        try {
          const extracted = await fetchPageReadableContent(item.url, 8000);
          if (extracted && extracted.length >= 200) {
            fullContent = extracted;
          }
        } catch {
          // Pode extrair sob demanda ao clicar em "Ler Teor Completo"
        }
      }

      const classified = classifyLegalDocument(
        item.title,
        `${item.summary} ${fullContent.slice(0, 500)}`,
        item.court,
        item.categories || []
      );

      const id = `jur-${crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 20)}`;
      const isPauta = classified.kind === 'PAUTA';

      await upsertJurisprudenceRecord({
        id,
        court: item.court || classified.court,
        kind: classified.kind,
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
      } else {
        stats.syncedDecisions += 1;
      }
    }
  } catch (err) {
    stats.errors.push(`STF/STJ: ${err?.message || 'falha'}`);
  }

  // 3. Pauta real de julgamentos futuros (STF e STJ)
  try {
    const pautas = await fetchUpcomingJudgments();
    for (const item of pautas) {
      const classified = classifyLegalDocument(
        item.title,
        item.summary || '',
        item.court || 'STF'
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
  const fullContent = row.fullContent || '';
  return {
    id: row.id,
    court: row.court,
    kind: row.kind,
    sourceName: row.sourceName || `${row.court} Oficial`,
    referenceCode: row.referenceCode || '',
    area: row.area,
    topics,
    title: row.title,
    summary: row.summary || '',
    fullContent,
    hasFullContent: fullContent.length >= 180 || row.kind === 'SUMULA',
    url: row.url || '',
    publishedAt: row.publishedAt,
    scheduledDate: row.scheduledDate || '',
    notifyEnabled: Number(row.notifyEnabled) === 1,
    isRead: Number(row.isRead) === 1,
    notes: row.notes || '',
  };
}

// GET /api/jurisprudence
router.get('/', async (req, res) => {
  try {
    await ensureSeedSumulas();
    const {
      court = '',
      kind = '',
      source = '',
      area = '',
      topic = '',
      readStatus = '',
      q = '',
      limit = '350',
    } = req.query;

    const allRows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" ORDER BY "publishedAt" DESC LIMIT 1500`
    );
    const hydrated = allRows.map(hydrateRow);

    const areaCounts = {};
    const topicSet = new Set();
    let stfCount = 0;
    let stjCount = 0;
    let sumulaCount = 0;
    let decisaoCount = 0;
    let pautaCount = 0;
    let dizerODireitoCount = 0;

    hydrated.forEach((item) => {
      areaCounts[item.area] = (areaCounts[item.area] || 0) + 1;
      item.topics.forEach((t) => topicSet.add(t));
      if (item.court === 'STF') stfCount += 1;
      if (item.court === 'STJ') stjCount += 1;
      if (item.kind === 'SUMULA') sumulaCount += 1;
      else if (item.kind === 'PAUTA') pautaCount += 1;
      else decisaoCount += 1;
      if (item.sourceName === 'Dizer o Direito') dizerODireitoCount += 1;
    });

    const upcomingAlerts = hydrated
      .filter((item) => item.kind === 'PAUTA' && !item.isRead)
      .slice(0, 8);

    const filtered = hydrated.filter((item) => {
      if (court && item.court !== String(court).toUpperCase()) return false;
      if (kind && item.kind !== String(kind).toUpperCase()) return false;
      if (source && item.sourceName !== String(source)) return false;
      if (area && item.area !== String(area)) return false;
      if (topic && !item.topics.includes(String(topic))) return false;
      if (readStatus === 'read' && !item.isRead) return false;
      if (readStatus === 'unread' && item.isRead) return false;
      if (q) {
        const needle = normalizeText(q);
        const hay = normalizeText(
          `${item.referenceCode} ${item.title} ${item.summary} ${item.fullContent.slice(0, 1200)} ${item.area} ${item.topics.join(' ')} ${item.notes} ${item.sourceName}`
        );
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const maxItems = Math.min(600, Math.max(20, Number(limit) || 350));

    res.json({
      items: filtered.slice(0, maxItems),
      totalMatched: filtered.length,
      upcomingAlerts,
      facets: {
        areas: Object.entries(areaCounts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count),
        topics: Array.from(topicSet).sort((a, b) => a.localeCompare(b)),
        totals: {
          all: hydrated.length,
          stf: stfCount,
          stj: stjCount,
          sumula: sumulaCount,
          decisao: decisaoCount,
          pauta: pautaCount,
          dizerODireito: dizerODireitoCount,
        },
      },
    });
  } catch (err) {
    console.error('[Jurisprudence GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar jurisprudência.' });
  }
});

// POST /api/jurisprudence/sync -> sincroniza Decisões (teor), Pautas e Dizer o Direito
router.post('/sync', async (_req, res) => {
  try {
    const stats = await syncDecisionsPautasAndDizerODireito();
    res.json({ ok: true, ...stats });
  } catch (err) {
    console.error('[Jurisprudence Sync Error]', err);
    res.status(500).json({ error: 'Não foi possível sincronizar STF, STJ e Dizer o Direito agora.' });
  }
});

// POST /api/jurisprudence/sync-sumulas -> importa Súmulas Oficiais do STF, STJ e Súmulas Comentadas (Dizer o Direito)
router.post('/sync-sumulas', async (_req, res) => {
  try {
    await ensureSeedSumulas();
    const errors = [];
    let stjCount = 0;
    let stfCount = 0;
    let dodSumulasCount = 0;

    const [stjResult, stfResult, dodResult] = await Promise.allSettled([
      fetchOfficialStjSumulas(),
      fetchOfficialStfSumulas(),
      fetchDizerODireitoSumulas(80),
    ]);

    if (stjResult.status === 'fulfilled') {
      for (const s of stjResult.value) {
        const classified = classifyLegalDocument(s.title, s.summary, 'STJ', [], s.areaHint || '');
        await upsertJurisprudenceRecord({
          ...s,
          area: classified.area,
          topics: classified.topics,
          scheduledDate: '',
          notifyEnabled: false,
        });
        stjCount += 1;
      }
    } else {
      errors.push(`STJ: ${stjResult.reason?.message || 'indisponível'}`);
    }

    if (stfResult.status === 'fulfilled') {
      for (const s of stfResult.value) {
        const classified = classifyLegalDocument(s.title, s.summary, 'STF', [], s.areaHint || '');
        await upsertJurisprudenceRecord({
          ...s,
          area: classified.area,
          topics: classified.topics,
          scheduledDate: '',
          notifyEnabled: false,
        });
        stfCount += 1;
      }
    } else {
      errors.push(`STF: ${stfResult.reason?.message || 'indisponível'}`);
    }

    if (dodResult.status === 'fulfilled') {
      for (const p of dodResult.value) {
        const classified = classifyLegalDocument(
          p.title,
          `${p.summary} ${(p.fullContent || '').slice(0, 600)}`,
          'AUTO',
          p.categories || []
        );
        const id = `sum-dod-${crypto.createHash('sha1').update(p.url).digest('hex').slice(0, 20)}`;
        await upsertJurisprudenceRecord({
          id,
          court: classified.court,
          kind: 'SUMULA',
          sourceName: 'Dizer o Direito',
          referenceCode: classified.referenceCode || `Súmula (${classified.court})`,
          area: classified.area,
          topics: classified.topics,
          title: p.title,
          summary: p.summary || (p.fullContent || '').slice(0, 420),
          fullContent: p.fullContent || p.summary || '',
          url: p.url,
          publishedAt: p.publishedAt,
          scheduledDate: '',
          notifyEnabled: false,
        });
        if (classified.court === 'STF') stfCount += 1;
        else stjCount += 1;
        dodSumulasCount += 1;
      }
    }

    const totalInDbRow = await prisma.$queryRawUnsafe(
      `SELECT COUNT(*) as total FROM "JurisprudenceItem" WHERE "kind" = 'SUMULA'`
    );
    const totalSumulasInDb = Number(totalInDbRow?.[0]?.total || 0);

    res.json({
      ok: true,
      stjCount,
      stfCount,
      dodSumulasCount,
      totalImported: stjCount + stfCount,
      totalSumulasInDb,
      errors,
    });
  } catch (err) {
    console.error('[Sumulas Sync Error]', err);
    res.status(500).json({ error: 'Erro ao importar súmulas oficiais do STF e STJ.' });
  }
});

// GET /api/jurisprudence/:id/content -> lê e armazena em cache o teor completo oficial da decisão
router.get('/:id/content', async (req, res) => {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" WHERE "id" = ?`,
      req.params.id
    );
    if (!rows?.[0]) {
      return res.status(404).json({ error: 'Registro não encontrado.' });
    }

    const item = hydrateRow(rows[0]);

    // Se já tiver teor completo salvo em cache (ou for súmula), retorna imediatamente
    if (item.kind === 'SUMULA' || (item.fullContent && item.fullContent.length >= 350)) {
      if (!item.fullContent) item.fullContent = item.summary;
      return res.json(item);
    }

    // Extrai o teor diretamente da página oficial e salva em cache SQLite
    if (item.url && /^https?:\/\//i.test(item.url)) {
      try {
        const extracted = await fetchPageReadableContent(item.url, 12000);
        if (extracted && extracted.length >= 160) {
          await prisma.$executeRawUnsafe(
            `UPDATE "JurisprudenceItem" SET "fullContent" = ? WHERE "id" = ?`,
            extracted,
            item.id
          );
          item.fullContent = extracted;
          item.hasFullContent = true;
        }
      } catch {
        // Fallback para o resumo salvo
      }
    }

    if (!item.fullContent) {
      item.fullContent = item.summary;
    }

    res.json(item);
  } catch (err) {
    console.error('[Jurisprudence Content Error]', err);
    res.status(500).json({ error: 'Erro ao obter teor completo da decisão.' });
  }
});

// POST /api/jurisprudence -> cadastro manual
router.post('/', async (req, res) => {
  try {
    const {
      court = 'STJ',
      kind = 'DECISAO',
      sourceName = 'Cadastro Manual',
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
      return res.status(400).json({ error: 'Informe o título da súmula, decisão ou pauta.' });
    }

    const auto = classifyLegalDocument(title, `${summary} ${fullContent}`, court);
    const finalArea = String(area).trim() || auto.area;
    const finalTopics = Array.isArray(topics) && topics.length > 0 ? topics : auto.topics;
    const validKind = ['SUMULA', 'DECISAO', 'PAUTA'].includes(String(kind).toUpperCase())
      ? String(kind).toUpperCase()
      : 'DECISAO';

    const id = `jur-custom-${crypto.randomBytes(6).toString('hex')}`;
    const publishedAt = new Date().toISOString();
    const textBody = String(fullContent || summary || '').trim();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "JurisprudenceItem"
        ("id", "court", "kind", "sourceName", "referenceCode", "area", "topicsJson", "title", "summary", "fullContent", "url", "publishedAt", "scheduledDate", "notifyEnabled", "isRead", "notes")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      String(court).toUpperCase() === 'STF' ? 'STF' : 'STJ',
      validKind,
      String(sourceName || 'Cadastro Manual').trim(),
      String(referenceCode).trim(),
      finalArea,
      JSON.stringify(finalTopics),
      String(title).trim(),
      String(summary || textBody.slice(0, 420)).trim(),
      textBody,
      String(url).trim(),
      publishedAt,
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
    res.status(500).json({ error: 'Erro ao salvar item de jurisprudência.' });
  }
});

// PATCH /api/jurisprudence/:id -> atualiza leitura, anotações, notificação ou status de pauta
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { isRead, notes, notifyEnabled, kind } = req.body || {};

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
    if (kind && ['SUMULA', 'DECISAO', 'PAUTA'].includes(String(kind).toUpperCase())) {
      await prisma.$executeRawUnsafe(
        `UPDATE "JurisprudenceItem" SET "kind" = ? WHERE "id" = ?`,
        String(kind).toUpperCase(),
        id
      );
    }

    const updated = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" WHERE "id" = ?`,
      id
    );
    if (!updated?.[0]) {
      return res.status(404).json({ error: 'Registro não encontrado.' });
    }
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
