import express from 'express';
import crypto from 'crypto';
import { prisma } from '../server.js';
import { fetchRssFeed } from '../utils/rssHelper.js';

const router = express.Router();

const JURIS_FEEDS = [
  {
    court: 'STF',
    sourceName: 'STF',
    url: 'https://noticias.stf.jus.br/feed/',
    fallbackUrl: 'https://portal.stf.jus.br/noticias/rss.asp',
  },
  {
    court: 'STJ',
    sourceName: 'STJ',
    url: 'https://res.stj.jus.br/hrestp-c-portalp/RSS.xml',
    fallbackUrl: 'https://www.stj.jus.br/sites/portalp/SiteAssets/rss/noticias.xml',
  },
  {
    court: 'AUTO',
    sourceName: 'Dizer o Direito',
    url: 'https://www.dizerodireito.com.br/feeds/posts/default?alt=rss',
    fallbackUrl: null,
  },
];

// Base inicial essencial de Súmulas do STF (Vinculantes e Comuns) e do STJ para consulta imediata offline
const INITIAL_SUMULAS = [
  {
    id: 'sum-sv-11',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula Vinculante 11',
    area: 'Direito Processual Penal',
    topics: ['Uso de Algemas', 'Prisão e Direitos Fundamentais'],
    title: 'Súmula Vinculante 11 do STF — Uso excepcional de algemas',
    summary:
      'Só é lícito o uso de algemas em casos de resistência e de fundado receio de fuga ou de perigo à integridade física própria ou alheia, por parte do preso ou de terceiros, justificada a excepcionalidade por escrito, sob pena de responsabilidade disciplinar, civil e penal do agente ou da autoridade e de nulidade da prisão ou do ato processual a que se refere, sem prejuízo da responsabilidade civil do Estado.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=26&sumula=1220',
    publishedAt: '2008-08-22T12:00:00.000Z',
  },
  {
    id: 'sum-sv-13',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula Vinculante 13',
    area: 'Direito Administrativo',
    topics: ['Nepotismo', 'Princípios da Administração Pública', 'Cargos em Comissão'],
    title: 'Súmula Vinculante 13 do STF — Vedação ao nepotismo na Administração Pública',
    summary:
      'A nomeação de cônjuge, companheiro ou parente em linha reta, colateral ou por afinidade, até o terceiro grau, inclusive, da autoridade nomeante ou de servidor da mesma pessoa jurídica investido em cargo de direção, chefia ou assessoramento, para o exercício de cargo em comissão ou de confiança ou, ainda, de função gratificada na administração pública direta e indireta em qualquer dos poderes da União, dos Estados, do Distrito Federal e dos Municípios, compreendido o ajuste mediante designações recíprocas, viola a Constituição Federal.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=26&sumula=1227',
    publishedAt: '2008-08-29T12:00:00.000Z',
  },
  {
    id: 'sum-sv-14',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula Vinculante 14',
    area: 'Direito Processual Penal',
    topics: ['Inquérito Policial', 'Ampla Defesa', 'Acesso aos Autos'],
    title: 'Súmula Vinculante 14 do STF — Acesso do defensor aos elementos do inquérito policial',
    summary:
      'É direito do defensor, no interesse do representado, ter acesso amplo aos elementos de prova que, já documentados em procedimento investigatório realizado por órgão com competência de polícia judiciária, digam respeito ao exercício do direito de defesa.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=26&sumula=1230',
    publishedAt: '2009-02-09T12:00:00.000Z',
  },
  {
    id: 'sum-sv-24',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula Vinculante 24',
    area: 'Direito Penal',
    topics: ['Crimes contra a Ordem Tributária', 'Lançamento Definitivo'],
    title: 'Súmula Vinculante 24 do STF — Crime material contra a ordem tributária',
    summary:
      'Não se tipifica crime material contra a ordem tributária, previsto no art. 1º, incisos I a IV, da Lei nº 8.137/90, antes do lançamento definitivo do tributo.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=26&sumula=1265',
    publishedAt: '2009-12-11T12:00:00.000Z',
  },
  {
    id: 'sum-sv-56',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula Vinculante 56',
    area: 'Direito Penal',
    topics: ['Execução Penal', 'Regime Prisional', 'Falta de Vagas'],
    title: 'Súmula Vinculante 56 do STF — Falta de estabelecimento penal adequado',
    summary:
      'A falta de estabelecimento penal adequado não autoriza a manutenção do condenado em regime prisional mais gravoso, devendo-se observar, nessa hipótese, os parâmetros fixados no RE 641.320/RS.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=26&sumula=3352',
    publishedAt: '2016-08-08T12:00:00.000Z',
  },
  {
    id: 'sum-stf-473',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula 473 STF',
    area: 'Direito Administrativo',
    topics: ['Atos Administrativos', 'Autotutela', 'Anulação e Revogação'],
    title: 'Súmula 473 do STF — Poder de autotutela da Administração Pública',
    summary:
      'A administração pode anular seus próprios atos, quando eivados de vícios que os tornam ilegais, porque deles não se originam direitos; ou revogá-los, por motivo de conveniência ou oportunidade, respeitados os direitos adquiridos, e ressalvada, em todos os casos, a apreciação judicial.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=30&sumula=1970',
    publishedAt: '1969-12-03T12:00:00.000Z',
  },
  {
    id: 'sum-stf-610',
    court: 'STF',
    kind: 'SUMULA',
    referenceCode: 'Súmula 610 STF',
    area: 'Direito Penal',
    topics: ['Latrocínio', 'Crimes contra o Patrimônio', 'Consumação'],
    title: 'Súmula 610 do STF — Consumação do crime de latrocínio',
    summary:
      'Há crime de latrocínio, quando o homicídio se consuma, ainda que não realize o agente a subtração de bens da vítima.',
    url: 'https://portal.stf.jus.br/jurisprudencia/sumariosumulas.asp?base=30&sumula=2720',
    publishedAt: '1984-10-17T12:00:00.000Z',
  },
  {
    id: 'sum-stj-231',
    court: 'STJ',
    kind: 'SUMULA',
    referenceCode: 'Súmula 231 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria da Pena', 'Atenuantes'],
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
    referenceCode: 'Súmula 444 STJ',
    area: 'Direito Penal',
    topics: ['Dosimetria da Pena', 'Presunção de Inocência', 'Maus Antecedentes'],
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
    referenceCode: 'Súmula 500 STJ',
    area: 'Direito Penal',
    topics: ['Corrupção de Menores', 'ECA', 'Crime Formal'],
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
    referenceCode: 'Súmula 545 STJ',
    area: 'Direito Penal',
    topics: ['Confissão Espontânea', 'Dosimetria da Pena'],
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
    referenceCode: 'Súmula 582 STJ',
    area: 'Direito Penal',
    topics: ['Roubo', 'Crimes contra o Patrimônio', 'Consumação'],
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
    referenceCode: 'Súmula 588 STJ',
    area: 'Direito Penal',
    topics: ['Violência Doméstica / Maria da Penha', 'Substituição da Pena'],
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
    referenceCode: 'Súmula 599 STJ',
    area: 'Direito Penal',
    topics: ['Princípio da Insignificância', 'Crimes contra a Administração Pública'],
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
    referenceCode: 'Súmula 636 STJ',
    area: 'Direito Administrativo',
    topics: ['Folha de Antecedentes', 'Processo Administrativo Disciplinar', 'Servidores Públicos'],
    title: 'Súmula 636 do STJ — Folha de antecedentes criminais em PAD',
    summary:
      'A folha de antecedentes criminais é documento suficiente a comprovar os maus antecedentes e a reincidência.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2019-06-27T12:00:00.000Z',
  },
  {
    id: 'sum-stj-650',
    court: 'STJ',
    kind: 'SUMULA',
    referenceCode: 'Súmula 650 STJ',
    area: 'Direito Administrativo',
    topics: ['Servidores Públicos', 'Poder Disciplinar', 'Demissão'],
    title: 'Súmula 650 do STJ — Controle jurisdicional do PAD e proporcionalidade',
    summary:
      'A autoridade administrativa não dispõe de discricionariedade para aplicar ao servidor pena diversa de demissão quando caraterizadas as hipóteses previstas no artigo 132 da Lei nº 8.112/1990.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2021-09-27T12:00:00.000Z',
  },
  {
    id: 'sum-stj-667',
    court: 'STJ',
    kind: 'SUMULA',
    referenceCode: 'Súmula 667 STJ',
    area: 'Direito Penal',
    topics: ['Tráfico de Drogas', 'Crimes Hediondos', 'Execução Penal'],
    title: 'Súmula 667 do STJ — Eventualidade e aplicação em tráfico/execução',
    summary:
      'Eventual aceitação de proposta de suspensão condicional do processo não prejudica a análise do pedido de trancamento da ação penal quando evidente a atipicidade da conduta.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2024-04-15T12:00:00.000Z',
  },
  {
    id: 'sum-stj-385',
    court: 'STJ',
    kind: 'SUMULA',
    referenceCode: 'Súmula 385 STJ',
    area: 'Direito Civil',
    topics: ['Responsabilidade Civil', 'Dano Moral', 'Direito do Consumidor'],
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
    referenceCode: 'Súmula 479 STJ',
    area: 'Direito do Consumidor',
    topics: ['Responsabilidade Objetiva', 'Instituições Financeiras', 'Fortuito Interno'],
    title: 'Súmula 479 do STJ — Responsabilidade objetiva dos bancos por fraudes',
    summary:
      'As instituições financeiras respondem objetivamente pelos danos gerados por fortuito interno relativo a fraudes e delitos praticados por terceiros no âmbito de operações bancárias.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2012-08-01T12:00:00.000Z',
  },
  {
    id: 'sum-stj-608',
    court: 'STJ',
    kind: 'SUMULA',
    referenceCode: 'Súmula 608 STJ',
    area: 'Direito do Consumidor',
    topics: ['Planos de Saúde', 'Código de Defesa do Consumidor'],
    title: 'Súmula 608 do STJ — Aplicação do CDC aos planos de saúde',
    summary:
      'Aplica-se o Código de Defesa do Consumidor aos contratos de plano de saúde, salvo os administrados por entidades de autogestão.',
    url: 'https://scon.stj.jus.br/SCON/sumstj/',
    publishedAt: '2018-04-17T12:00:00.000Z',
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
      'banco',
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
      'prescricao',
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
      'revisao da vida toda',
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
  { topic: 'Prisão Preventiva e Medidas Cautelares', keywords: ['prisao preventiva', 'cautelar', 'audiencia de custodia', 'flagrante', 'habeas corpus'] },
  { topic: 'Provas, Buscas e Nulidades', keywords: ['busca e apreensao', 'domicilio', 'interceptacao', 'cadeia de custodia', 'reconhecimento', 'prova ilicita', 'nulidade'] },
  { topic: 'Dosimetria e Execução Penal', keywords: ['dosimetria', 'pena base', 'atenuante', 'reincidencia', 'execucao penal', 'progressao de regime', 'remicao', 'indulto'] },
  { topic: 'Tráfico e Lei de Drogas', keywords: ['trafico', 'drogas', 'entorpecente', 'trafico privilegiado'] },
  { topic: 'Crimes contra o Patrimônio', keywords: ['furto', 'roubo', 'latrocinio', 'estelionato', 'apropriacao indebita', 'insignificancia'] },
  { topic: 'Violência Doméstica / Maria da Penha', keywords: ['maria da penha', 'violencia domestica', 'feminicidio', 'medida protetiva'] },
  { topic: 'Tribunal do Júri', keywords: ['tribunal do juri', 'juri', 'pronuncia', 'homicidio'] },
  { topic: 'Improbidade Administrativa', keywords: ['improbidade', 'ato de improbidade', 'enriquecimento ilicito'] },
  { topic: 'Servidores Públicos e Concursos', keywords: ['servidor', 'concurso publico', 'pad', 'demissao', 'nepotismo', 'cargo em comissao'] },
  { topic: 'Licitações e Contratos Públicos', keywords: ['licitacao', 'licitacoes', 'contrato administrativo', 'concessao'] },
  { topic: 'Atos e Responsabilidade do Estado', keywords: ['ato administrativo', 'autotutela', 'responsabilidade civil do estado', 'desapropriacao'] },
  { topic: 'Controle de Constitucionalidade', keywords: ['adi', 'adc', 'adpf', 'inconstitucional', 'constitucionalidade', 'repercussao geral'] },
  { topic: 'Direitos e Garantias Fundamentais', keywords: ['direitos fundamentais', 'liberdade de expressao', 'privacidade', 'lgpd', 'ampla defesa', 'presuncao de inocencia'] },
  { topic: 'Responsabilidade Civil e Danos Morais', keywords: ['dano moral', 'danos morais', 'indenizacao', 'responsabilidade civil'] },
  { topic: 'Família e Sucessões', keywords: ['alimentos', 'pensao alimenticia', 'divorcio', 'guarda', 'uniao estavel', 'inventario', 'heranca'] },
  { topic: 'Contratos, Bancos e Consumidor', keywords: ['consumidor', 'cdc', 'plano de saude', 'banco', 'fraude', 'contrato', 'locacao', 'imovel'] },
  { topic: 'Tributos e Execução Fiscal', keywords: ['icms', 'iss', 'iptu', 'irpf', 'pis', 'cofins', 'tributo', 'execucao fiscal', 'imposto'] },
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

function classifyLegalDocument(title, summary, defaultCourt = 'STJ') {
  const norm = ` ${normalizeText(`${title} ${summary}`)} `;

  // 1. Detecta Tribunal (STF ou STJ)
  let court = defaultCourt;
  if (court === 'AUTO') {
    const hasStf = /\bstf\b|supremo tribunal federal|sumula vinculante|\badi\b|\badpf\b|repercussao geral/.test(
      norm
    );
    const hasStj = /\bstj\b|superior tribunal de justica|recurso especial|tema repetitivo|\bresp\b/.test(
      norm
    );
    if (hasStf && !hasStj) court = 'STF';
    else if (hasStj) court = 'STJ';
    else return null; // Ignora posts que não mencionam STF nem STJ
  }

  // 2. Detecta Tipo (Súmula vs Decisão)
  const isSumula = /\bsumula\b|enunciado de sumula|sumula vinculante/.test(norm);
  const kind = isSumula ? 'SUMULA' : 'DECISAO';

  // Extrai código de referência (ex.: Súmula 667, RE 123456, REsp 1987654, HC 123456, ADI 5555)
  let referenceCode = '';
  const refMatch =
    /\b(S[úu]mula\s+Vinculante\s+n?[º°.]?\s*\d+|S[úu]mula\s+n?[º°.]?\s*\d+|(?:ADI|ADC|ADPF|RE|ARE|HC|RHC|REsp|AREsp|EREsp|RMS|MS|AgRg|Tema)\s+n?[º°.]?\s*[\d.]+)\b/i.exec(
      `${title} ${summary}`
    );
  if (refMatch) {
    referenceCode = refMatch[1].replace(/\s+/g, ' ').trim();
  }

  // 3. Classifica Área do Direito por pontuação
  let bestArea = court === 'STF' ? 'Direito Constitucional' : 'Direito Civil';
  let bestScore = 0;

  for (const rule of AREA_RULES) {
    let score = 0;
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

  // 4. Extrai Conteúdos / Temas tratados
  const topics = [];
  for (const rule of TOPIC_RULES) {
    if (rule.keywords.some((kw) => norm.includes(kw))) {
      topics.push(rule.topic);
      if (topics.length >= 4) break;
    }
  }
  if (topics.length === 0) {
    topics.push(isSumula ? 'Enunciado Sumular' : 'Julgado Recente');
  }

  return { court, kind, referenceCode, area: bestArea, topics };
}

async function ensureSeedSumulas() {
  const countRow = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as total FROM "JurisprudenceItem"`);
  if (Number(countRow?.[0]?.total || 0) > 0) return;

  for (const item of INITIAL_SUMULAS) {
    await prisma.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "JurisprudenceItem"
        ("id", "court", "kind", "referenceCode", "area", "topicsJson", "title", "summary", "url", "publishedAt", "isRead", "notes")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '')`,
      item.id,
      item.court,
      item.kind,
      item.referenceCode,
      item.area,
      JSON.stringify(item.topics),
      item.title,
      item.summary,
      item.url,
      item.publishedAt
    );
  }
}

async function syncTribunals() {
  await ensureSeedSumulas();
  const stats = { synced: 0, errors: [] };

  await Promise.all(
    JURIS_FEEDS.map(async (feed) => {
      let items = [];
      try {
        items = await fetchRssFeed(feed.url, feed.sourceName);
      } catch (err) {
        if (feed.fallbackUrl) {
          try {
            items = await fetchRssFeed(feed.fallbackUrl, feed.sourceName);
          } catch (err2) {
            stats.errors.push(`${feed.sourceName}: ${err2?.message || err?.message}`);
            return;
          }
        } else {
          stats.errors.push(`${feed.sourceName}: ${err?.message}`);
          return;
        }
      }

      for (const item of items.slice(0, 25)) {
        const classified = classifyLegalDocument(item.title, item.summary, feed.court);
        if (!classified) continue;

        const id = `jur-${crypto.createHash('sha1').update(item.url).digest('hex').slice(0, 20)}`;
        await prisma.$executeRawUnsafe(
          `INSERT INTO "JurisprudenceItem"
            ("id", "court", "kind", "referenceCode", "area", "topicsJson", "title", "summary", "url", "publishedAt", "isRead", "notes")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '')
           ON CONFLICT("id") DO UPDATE SET
             "title" = excluded."title",
             "summary" = excluded."summary",
             "area" = excluded."area",
             "topicsJson" = excluded."topicsJson",
             "referenceCode" = CASE WHEN excluded."referenceCode" != '' THEN excluded."referenceCode" ELSE "JurisprudenceItem"."referenceCode" END`,
          id,
          classified.court,
          classified.kind,
          classified.referenceCode || '',
          classified.area,
          JSON.stringify(classified.topics),
          item.title,
          item.summary || 'Acesse a fonte oficial para ler a íntegra da decisão.',
          item.url,
          item.publishedAt
        );
        stats.synced += 1;
      }
    })
  );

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
  return {
    id: row.id,
    court: row.court,
    kind: row.kind,
    referenceCode: row.referenceCode || '',
    area: row.area,
    topics,
    title: row.title,
    summary: row.summary || '',
    url: row.url || '',
    publishedAt: row.publishedAt,
    isRead: Number(row.isRead) === 1,
    notes: row.notes || '',
  };
}

// GET /api/jurisprudence
router.get('/', async (req, res) => {
  try {
    await ensureSeedSumulas();
    const { court = '', kind = '', area = '', topic = '', readStatus = '', q = '' } = req.query;

    const allRows = await prisma.$queryRawUnsafe(
      `SELECT * FROM "JurisprudenceItem" ORDER BY "publishedAt" DESC LIMIT 400`
    );
    const hydrated = allRows.map(hydrateRow);

    // Calcula facetas (Áreas e Conteúdos) a partir de todos os itens
    const areaCounts = {};
    const topicSet = new Set();
    let stfCount = 0;
    let stjCount = 0;
    let sumulaCount = 0;
    let decisaoCount = 0;

    hydrated.forEach((item) => {
      areaCounts[item.area] = (areaCounts[item.area] || 0) + 1;
      item.topics.forEach((t) => topicSet.add(t));
      if (item.court === 'STF') stfCount += 1;
      if (item.court === 'STJ') stjCount += 1;
      if (item.kind === 'SUMULA') sumulaCount += 1;
      else decisaoCount += 1;
    });

    const filtered = hydrated.filter((item) => {
      if (court && item.court !== String(court).toUpperCase()) return false;
      if (kind && item.kind !== String(kind).toUpperCase()) return false;
      if (area && item.area !== String(area)) return false;
      if (topic && !item.topics.includes(String(topic))) return false;
      if (readStatus === 'read' && !item.isRead) return false;
      if (readStatus === 'unread' && item.isRead) return false;
      if (q) {
        const needle = normalizeText(q);
        const hay = normalizeText(
          `${item.referenceCode} ${item.title} ${item.summary} ${item.area} ${item.topics.join(' ')} ${item.notes}`
        );
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    res.json({
      items: filtered,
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
        },
      },
    });
  } catch (err) {
    console.error('[Jurisprudence GET Error]', err);
    res.status(500).json({ error: 'Erro ao carregar jurisprudência.' });
  }
});

// POST /api/jurisprudence/sync -> busca decisões e súmulas atualizadas no STF e STJ
router.post('/sync', async (_req, res) => {
  try {
    const stats = await syncTribunals();
    res.json({ ok: true, ...stats });
  } catch (err) {
    console.error('[Jurisprudence Sync Error]', err);
    res.status(500).json({ error: 'Não foi possível sincronizar STF e STJ agora.' });
  }
});

// POST /api/jurisprudence -> cadastro manual de uma súmula ou decisão
router.post('/', async (req, res) => {
  try {
    const {
      court = 'STJ',
      kind = 'DECISAO',
      referenceCode = '',
      area = '',
      topics = [],
      title = '',
      summary = '',
      url = '',
      notes = '',
    } = req.body || {};

    if (!String(title).trim()) {
      return res.status(400).json({ error: 'Informe o título da súmula ou decisão.' });
    }

    const auto = classifyLegalDocument(title, summary, court) || {
      area: 'Direito Constitucional',
      topics: ['Estudo Manual'],
    };

    const finalArea = String(area).trim() || auto.area;
    const finalTopics = Array.isArray(topics) && topics.length > 0 ? topics : auto.topics;
    const id = `jur-custom-${crypto.randomBytes(6).toString('hex')}`;
    const publishedAt = new Date().toISOString();

    await prisma.$executeRawUnsafe(
      `INSERT INTO "JurisprudenceItem"
        ("id", "court", "kind", "referenceCode", "area", "topicsJson", "title", "summary", "url", "publishedAt", "isRead", "notes")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      String(court).toUpperCase() === 'STF' ? 'STF' : 'STJ',
      String(kind).toUpperCase() === 'SUMULA' ? 'SUMULA' : 'DECISAO',
      String(referenceCode).trim(),
      finalArea,
      JSON.stringify(finalTopics),
      String(title).trim(),
      String(summary).trim(),
      String(url).trim(),
      publishedAt,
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

// PATCH /api/jurisprudence/:id -> marca como estudada / atualiza anotações
router.patch('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { isRead, notes } = req.body || {};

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

// DELETE /api/jurisprudence/:id
router.delete('/:id', async (req, res) => {
  try {
    await prisma.$executeRawUnsafe(`DELETE FROM "JurisprudenceItem" WHERE "id" = ?`, req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao excluir registro.' });
  }
});

export default router;
