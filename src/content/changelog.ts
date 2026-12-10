import { REPO_BLOB_URL, type PublicStatus } from "./status";

// Trechos entre crases são renderizados como <code>.
export interface ChangelogLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface ChangelogEntry {
  id: string;
  number: string;
  area: string;
  railLabel: string;
  date: string;
  dateLabel: string;
  dateShort: string;
  status: PublicStatus;
  title: string;
  problem: string;
  deliveries: string[];
  evidence: string;
  limit: string;
  links?: ChangelogLink[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "entry-011",
    number: "011",
    area: "Usabilidade do Piloto: Economia Antes do Cadastro, Rascunho e Portal do Consumidor",
    railLabel: "Usabilidade do piloto",
    date: "2026-12-10",
    dateLabel: "10 de dezembro de 2026",
    dateShort: "10 DEZ",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "O diagnóstico mostra a economia antes de pedir cadastro, guarda o progresso e leva o cliente ao portal, que mostra o andamento do caso em linguagem simples.",
    problem:
      "O diagnóstico pedia nome, e-mail, telefone e CNPJ antes de mostrar qualquer número, recomeçava do zero ao recarregar a página e abria com uma fatura de exemplo já preenchida, que podia virar um lead real. Depois do envio, o cliente não tinha caminho para o portal, e o portal ainda exibia termos internos como “Motor determinístico ADR-008” e “PostgreSQL Live”.",
    deliveries: [
      "**Economia antes do cadastro:** a jornada `/diagnostico` passou a seguir a ordem Fatura → Conferência → Diagnóstico → Propostas → Contato. O contato só é pedido depois que a pessoa vê a economia, ao lado de um resumo da rota que ela escolheu.",
      "**Exemplos fora dos leads reais:** o diagnóstico começa com a fatura vazia, os exemplos terminam em “Analisar a minha conta” e `POST /api/intakes` recusa faturas de exemplo com o código `SAMPLE_INVOICE`. Também saíram os valores inventados que preenchiam campos vazios (distribuidora, demanda, período e consumo).",
      "**Sem a fatura em mãos:** a pessoa pode digitar valor, consumo e mês de referência, e a tela marca esses dados como “Informado por você”. O mês lido pelo OCR passa por `normalizeInvoicePeriod` em vez de cair num mês fixo.",
      "**Progresso salvo:** rascunho guardado no navegador por 7 dias (`src/lib/diagnostic-draft.ts`), com o aviso “Continuamos de onde você parou” e a opção de recomeçar. O stepper não deixa pular para etapas ainda não alcançadas.",
      "**Do envio ao portal:** tela de sucesso com protocolo e próximos passos, link “Acompanhar no portal” também no e-mail de confirmação, e login com o e-mail já preenchido, mostrando só o Magic Link em produção.",
      "**Portal do consumidor em linguagem de PME:** linha do tempo do caso em 5 etapas com o protocolo (`src/domain/case-progress.ts`), estado vazio para quem ainda não enviou conta e textos sem jargão interno.",
      "**Acessibilidade:** os cartões de proposta viraram um grupo de opções que funciona pelo teclado (`role=\"radiogroup\"`, Enter e Espaço)."
    ],
    evidence:
      "86 testes Vitest aprovados com 100% de cobertura V8 em 22 módulos de `src/`, `npm run ci` verde (`check`, `typecheck`, `test` e `next build`) e jornada percorrida no Chrome em desktop e celular: digitação manual, rascunho retomado após recarregar, exemplo sem envio, envio com link para o portal e linha do tempo do caso.",
    limit:
      "Sem tráfego relevante no piloto, a nova ordem foi aplicada sem teste A/B; o efeito na conversão ainda precisa ser medido nos eventos de funil. A etapa mostrada ao cliente depende de o backoffice atualizar o caso no portal Admin.",
    links: [
      { label: "Fazer o diagnóstico", href: "/diagnostico" },
      { label: "Acompanhar no portal", href: "/login" }
    ]
  },
  {
    id: "entry-010",
    number: "010",
    area: "Grupo B, Parceiros B2B, Portais Sem Mocks & Satélite PVGIS",
    railLabel: "Grupo B, Parceiros & PVGIS",
    date: "2026-12-06",
    dateLabel: "6 de dezembro de 2026",
    dateShort: "06 DEZ",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "Abertura para Grupo B, onboarding público em /parceiros, satélite solar PVGIS e remoção dos mocks nos 4 portais.",
    problem:
      "O funil público focava apenas Grupo A, não havia porta de entrada para comercializadoras e usinas se cadastrarem sozinhas, a estimativa de usina própria não consultava irradiância por satélite, e os portais ainda mantinham estados de demonstração residuais em algumas telas.",
    deliveries: [
      "Abertura explícita para **Grupo A (Mercado Livre / ACL)** e **Grupo B (Baixa Tensão · Geração Compartilhada e Solar Própria)** na página inicial e em `/diagnostico?perfil=grupo-b`, com faturas de exemplo A4 e B1.",
      "Auto-cadastro público de **Comercializadoras Varejistas e Usinas GD** em `/parceiros` (`POST /api/partners`), gravando em `portal_users` com status `Pendente KYC`, criando ativos em `generation_assets` e notificando o backoffice via Resend.",
      "Eliminação dos mocks residuais nos 4 portais conectados ao PostgreSQL (`/api/portal/data` e `/api/portal/actions`): propostas reais de `energy_proposals` e seleção persistida no Consumidor, `baselineTotalBrl` real e histórico enviado na Comercializadora, lista multi-ativos e histórico de alocações em Usinas, e troca de papel RBAC + homologação de ativos no Admin.",
      "Dimensionamento gratuito de usina solar própria via **BrasilAPI CEP / Nominatim OSM + Satélite PVGIS (Comissão Europeia)** em `src/lib/solar-sizing.ts` e `GET /api/solar`, exibindo `kWp`, geração mensal esperada, produtividade (`kWh/kWp/dia`), área estimada e CAPEX referencial na Etapa 4 do diagnóstico."
    ],
    evidence:
      "74 testes Next/Vitest aprovados com 100% de cobertura V8 em 20 módulos de `src/` (`vitest run --coverage`), integrados à suíte completa de CI (`check`, `typecheck`, `test` e `next build`).",
    limit:
      "Assinatura digital de contratos e protocolo assistido junto às distribuidoras continuam dependentes de etapa concierge e de parceiros homologados em operação.",
    links: [
      { label: "Cadastrar como parceiro", href: "/parceiros" },
      { label: "Simular Grupo A ou B", href: "/diagnostico" }
    ]
  },
  {
    id: "entry-009",
    number: "009",
    area: "ANEEL Dados Abertos, Magic Link & Portais Reais",
    railLabel: "ANEEL & Portais Live",
    date: "2026-12-06",
    dateLabel: "6 de dezembro de 2026",
    dateShort: "06 DEZ",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "Consulta oficial às tarifas homologadas da ANEEL, login via Magic Link e os 4 portais conectados ao PostgreSQL.",
    problem:
      "Os 4 portais autenticavam apenas perfis demonstrativos sem senha e operavam em estado volátil de navegador, enquanto o diagnóstico ainda não consultava as resoluções tarifárias vigentes da ANEEL.",
    deliveries: [
      "Integração com a API CKAN de Dados Abertos da ANEEL (`GET /api/tariffs` e `src/lib/aneel-tariffs.ts`) e sincronização de 248 tarifas vigentes de 2026 das 10 principais distribuidoras (`CEMIG-D`, `CPFL-PAULISTA`, `ELETROPAULO`, `LIGHT SESA`, `COPEL-DIS`, `CELESC`, `ELEKTRO`, `COELBA`, `EDP SP`, `Neoenergia PE`) em `aneel_tariffs` (migration `010`).",
      "Autenticação sem senha fictícia bloqueada em produção (`DEMO_DATA_ONLY=false`) e substituída por Magic Link de uso único (TTL 15 min) enviado via Resend com provisionamento automático de consumidores que enviaram diagnóstico (`portal_users` e `portal_magic_links`).",
      "APIs autenticadas e isoladas por papel RBAC (`/api/portal/data` e `/api/portal/actions`) conectando Consumidor, Comercializadora, Usina GD e Backoffice Admin diretamente ao PostgreSQL na Railway e gravando eventos reais em `audit_trail`."
    ],
    evidence:
      "Migrações `009` e `010` ativas no PostgreSQL da Railway, 116 testes automatizados aprovados (100% de cobertura V8 em 17 módulos de `src/`), `GET /api/tariffs` respondendo `200` com `source: postgres` e Magic Link ativo em `milet.vercel.app`.",
    limit:
      "Listagem de múltiplas usinas/ofertas reais dentro do portal do consumidor, auto-cadastro de comercializadoras/usinas e dimensionamento solar local via satélite (PVGIS/Google Solar) ainda estão em evolução.",
    links: [
      { label: "Abrir login dos portais", href: "/login" },
      { label: "Ver diagnóstico", href: "/diagnostico" }
    ]
  },
  {
    id: "entry-008",
    number: "008",
    area: "Diagnóstico Real, S3, Postgres & Funil",
    railLabel: "Operação Real",
    date: "2026-12-06",
    dateLabel: "6 de dezembro de 2026",
    dateShort: "06 DEZ",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "Fim do fallback fake no diagnóstico: upload S3, OCR validado, persistência PostgreSQL/Resend e telemetria por etapa.",
    problem:
      "As rotas `/api/intakes` e `/api/extract-invoice` do App Router não salvavam leads nem arquivos no S3, devolviam dados da Padaria Horizonte se o OCR falhasse, exibiam propostas fixas independentes da fatura e permitiam login demo sem senha em produção.",
    deliveries: [
      "Upload real com assinatura AWS SigV4 (`src/lib/s3-storage.ts`) e remoção total do fallback sintético silencioso em `/api/extract-invoice`, substituído por validação determinística (`sanitizeAndCheckExtractedInvoice`) e opção explícita de preenchimento manual em caso de falha.",
      "Persistência real de leads em `public_intakes` e eventos de funil em `funnel_events` (`009_public_intakes_and_telemetry.sql` + `src/lib/postgres.ts`) com disparo transacional via Resend (`src/lib/resend-mailer.ts`).",
      "Substituição das propostas estáticas em `/diagnostico` por `buildDynamicProposalsForInvoice`, escalando cenários ACL e GD proporcionalmente à fatura analisada.",
      "Instrumentação consentida do funil completo (etapas 1–5, sucesso/falha de OCR, campos corrigidos na conferência e escolha de proposta), botão de revogação LGPD no rodapé e trava do login demonstrativo sem senha em produção."
    ],
    evidence:
      "Migração `009` validada em PGlite e suíte completa (static, foundation, Vercel e Next/Vitest) atualizada e aprovada após remoção dos mocks no diagnóstico.",
    limit:
      "Os 4 portais em `/portal/*` ainda operam em estado de demonstração local até a conexão de autenticação por Magic Link/OIDC e leitura direta do PostgreSQL; cenários de propostas usam premissas paramétricas até a ingestão automática das tarifas ANEEL.",
    links: [
      { label: "Testar diagnóstico", href: "/diagnostico" },
      { label: "Ver roadmap", href: "/roadmap" }
    ]
  },
  {
    id: "entry-007",
    number: "007",
    area: "Portais, Matching & Segurança",
    railLabel: "4 Portais & RBAC",
    date: "2026-11-22",
    dateLabel: "22 de novembro de 2026",
    dateShort: "22 NOV",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "Área logada dos 4 portais com sessão assinada, middleware RBAC, RLS no banco e hardening de API.",
    problem:
      "Os 4 portais da arquitetura-alvo estavam apenas planejados, enquanto o fluxo de entrada de faturas e APIs precisava de trava de tamanho, bloqueio de headers sintéticos em produção, assinatura S3 e proteção de PII antes do aceite.",
    deliveries: [
      "Criação de `/login`, `/api/portal/session` (cookie `HttpOnly` assinado via HMAC-SHA256) e middleware RBAC isolando `/portal/consumidor`, `/portal/comercializadora`, `/portal/usinas` e `/portal/admin`.",
      "Motor de matching multi-portal (`src/domain/matching-engine.ts`) e contratos (`@milet/contracts`) com regra Fio B (Lei 14.300), mascaramento LGPD de leads, alocação de cotas em usina GD e taxa Milet explícita.",
      "Migrações PostgreSQL `007_portals_schema.sql` e `008_portals_rls_grants.sql` com políticas RLS por organização e triggers append-only em `audit_trail`, testadas em PGlite.",
      "Três faturas B2B sintéticas em `assets/samples/` (Cemig A4, CPFL A4 e Enel B3), limite de 3 MB no upload, assinatura AWS SigV4 no adapter S3, escape HTML/rate-limit no intake e correção de segurança do Next.js para `16.4.6`.",
    ],
    evidence:
      "97 testes automatizados aprovados (static, foundation + PGlite RLS, Vercel e Next/Vitest com 100% de cobertura V8 em 10 arquivos de `src/`), `npm audit` sem vulnerabilidades e build de produção com 15 rotas.",
    limit:
      "Os portais autenticam perfis demo em sessão assinada e aguardam provedor OIDC/SSO, deploy na Vercel/Railway com variáveis reais (`MILET_SESSION_SECRET`, Postgres em nuvem, `GEMINI_API_KEY`) e parceiros comerciais.",
    links: [
      { label: "Abrir login dos portais", href: "/login" },
      { label: "Ver status no roadmap", href: "/roadmap#portais" },
    ],
  },
  {
    id: "entry-006",
    number: "006",
    area: "Arquitetura & Stack",
    railLabel: "Arquitetura-alvo",
    date: "2026-10-21",
    dateLabel: "21 de outubro de 2026",
    dateShort: "21 OUT",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "As páginas públicas entraram na mesma stack do produto, e a arquitetura-alvo foi registrada.",
    problem:
      "Roadmap e atualizações eram HTML solto na raiz, copiados por script próprio, enquanto protótipos antigos (`/app`, `/v2`, demo) continuavam publicados ao lado do diagnóstico atual.",
    deliveries: [
      "Roadmap e build in public viraram rotas Next.js com conteúdo versionado em TypeScript; o HTML original foi arquivado sem perda de texto.",
      "Protótipos legados deixam de ser publicados; seus endereços antigos redirecionam para `/diagnostico`.",
      "Arquitetura-alvo registrada: monolito modular (API NestJS + worker) na Railway, Next.js como camada de apresentação, PostgreSQL com isolamento por organização.",
      "Quatro portais e seus perfis de acesso definidos como plano: consumidor, comercializadora, usina e backoffice Milet.",
    ],
    evidence:
      "Build de produção gera `/roadmap` e `/build-in-public` como páginas estáticas; typecheck e suíte de testes aprovados.",
    limit:
      "Portais, login e permissões ainda não existem em código. O diagnóstico público continua sendo uma demonstração.",
    links: [{ label: "Ver plano no roadmap", href: "/roadmap#arquitetura" }],
  },
  {
    id: "entry-005",
    number: "005",
    area: "Storage & Intake",
    railLabel: "Storage & S3",
    date: "2026-10-19",
    dateLabel: "19 de outubro de 2026",
    dateShort: "19 OUT",
    status: { label: "Implementado na infra", tone: "implemented" },
    title: "Bucket S3 privado na Railway e segredos de produção ativos para intake consentido.",
    problem:
      "Para viabilizar upload seguro de faturas reais sem expor documentos publicamente, é necessária infraestrutura de quarentena com chaves de acesso criptografadas no servidor.",
    deliveries: [
      "Provisionamento de bucket privado S3-compatível na infraestrutura Railway.",
      "Cadastro de segredos de ambiente criptografados na Vercel (Produção e Preview) para integração com Gemini, Resend e S3.",
      "Isolamento rigoroso entre artefatos acadêmicos de especificação e o código de produto voltado ao usuário final.",
      "Fluxo de intake PME do Grupo A ativo com validação, consentimento explícito e triagem por IA com limites claros.",
    ],
    evidence:
      "Credenciais S3 validadas na Vercel; endpoint `POST /v1/intakes` operacional com fallback seguro em caso de indisponibilidade.",
    limit:
      "O upload de documentos reais com OCR direto permanecerá em fase de testes assistidos com revisão humana antes da abertura irrestrita ao público.",
    links: [{ label: "Acessar diagnóstico", href: "/diagnostico" }],
  },
  {
    id: "entry-004",
    number: "004",
    area: "Mobile Web",
    railLabel: "Mobile Web PWA",
    date: "2026-10-04",
    dateLabel: "04 de outubro de 2026",
    dateShort: "04 OUT",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "A jornada passou a ser instalável e resiliente à perda de rede.",
    problem:
      "O layout já era responsivo, mas ainda não existiam manifest, instalação ou um app shell offline verificável.",
    deliveries: [
      "PWA com nome, ícones oficiais, modo standalone e botão de instalação quando o navegador oferece o evento.",
      "Service worker armazena somente o shell e as fixtures sintéticas necessárias para abrir a jornada sem rede.",
      "Rotas de `/api` são excluídas explicitamente do cache; indisponibilidade aciona fallback local imediato na interface.",
    ],
    evidence:
      "Manifest, ícones e política do service worker são testados; a instalação pública é comprovada via artefatos em produção.",
    limit:
      "PWA não significa aplicativo nativo, distribuição em loja, push ou sincronização de dados reais sem autenticação.",
    links: [{ label: "Testar no app", href: "/diagnostico" }],
  },
  {
    id: "entry-003",
    number: "003",
    area: "API Sintética",
    railLabel: "API Sintética",
    date: "2026-10-04",
    dateLabel: "04 de outubro de 2026",
    dateShort: "04 OUT",
    status: { label: "Publicado", tone: "implemented" },
    title: "O app ganhou um endpoint público mínimo sem fingir persistência.",
    problem:
      "O frontend publicado só conseguia usar a fixture embutida, mesmo já existindo um contrato versionado para o caso sintético.",
    deliveries: [
      "Função Vercel same-origin em `/api/v1/cases/CASE-UC-MG-00482`, restrita à fixture canônica `synthetic_demo_only`.",
      "O app tenta a API por padrão; se ela não responder, mantém a jornada com fallback local identificado no topo da tela.",
      "Contrato, correlação e limites são testados sem banco, secrets, upload ou qualquer dado pessoal.",
    ],
    evidence:
      "Produção observada com HTTP 200, `synthetic_demo_only`, correlação preservada e `private, no-store`.",
    limit:
      "Este endpoint é stateless e público apenas para demonstração. Não é a API com PostgreSQL, OCR ou cobrança.",
    links: [
      { label: "Ver endpoint JSON", href: "https://milet.vercel.app/api/v1/cases/CASE-UC-MG-00482", external: true },
      { label: "Ver OpenAPI", href: "/openapi/v1/openapi.json", external: true },
    ],
  },
  {
    id: "entry-002",
    number: "002",
    area: "Runtime Sintético",
    railLabel: "Runtime & dados",
    date: "2026-10-04",
    dateLabel: "04 de outubro de 2026",
    dateShort: "04 OUT",
    status: { label: "Implementado no código", tone: "implemented" },
    title: "Do protótipo estático a um runtime implantável — ainda sem chamar isso de produção.",
    problem:
      "A jornada navegável não tinha contratos versionados, persistência tenant-scoped nem um caminho reproduzível fora do navegador.",
    deliveries: [
      "API NestJS, OpenAPI 3.1 e JSON Schemas versionados para o caso exclusivamente sintético.",
      "Adapters PostgreSQL com contexto de tenant, RLS, auditoria append-only e outbox com retry e DLQ.",
      "Imagens OCI non-root para API e worker, configuração fail-fast, CORS por allowlist e logs JSON.",
      "O portal consulta a API quando disponível; sem ela, exibe que está usando fixture local.",
    ],
    evidence:
      "67 testes automatizados aprovados na esteira local de CI, schemas JSON e contratos versionados.",
    limit:
      "API, worker e PostgreSQL estão prontos para implantação, operando em ambiente de testes; não há cobrança nem integração de distribuidora ativa.",
    links: [
      { label: "Abrir OpenAPI", href: "/openapi/v1/openapi.json", external: true },
      { label: "Abrir Schema", href: "/schemas/v1/synthetic-case.schema.json", external: true },
    ],
  },
  {
    id: "entry-001",
    number: "001",
    area: "Superfície Pública",
    railLabel: "Superfície pública",
    date: "2026-10-03",
    dateLabel: "03 de outubro de 2026",
    dateShort: "03 OUT",
    status: { label: "Implementado", tone: "implemented" },
    title: "O produto ganhou um lugar honesto para começar.",
    problem:
      "Roadmap e atualizações públicas não tinham rotas próprias, enquanto o backlog podia ser confundido com capacidade entregue.",
    deliveries: [
      "Roadmap público organizado em Agora, Próximo e Explorando, ligado aos épicos e histórias do projeto.",
      "Vocabulário explícito para separar planejado, protótipo, implementado e validado.",
      "Páginas públicas de demonstração com limites explícitos antes do primeiro clique.",
    ],
    evidence: "Arquivos implementados, verificados e disponíveis no portal público.",
    limit: "A publicação das páginas não comprova operação energética real em produção.",
  },
  {
    id: "entry-000",
    number: "000",
    area: "Fatia de Produto",
    railLabel: "Fatia de produto",
    date: "2026-10-03",
    dateLabel: "03 de outubro de 2026",
    dateShort: "03 OUT",
    status: { label: "Protótipo local", tone: "prototype" },
    title: "Da triagem à comparação, com um caso sintético.",
    problem:
      "Validar se donos de PME conseguem entender a decomposição de custos e comparar propostas sem spread oculto.",
    deliveries: [
      "Fixtures identificadas como demonstração e cálculos determinísticos testados.",
      "Ranking por custo total All-In, sem pagamento por posição ou spread oculto.",
      "Caminho visual de decomposição tarifária: TUSD, TE, encargos e perdas.",
    ],
    evidence: "Protótipo front-end navegável com regras determinísticas auditáveis.",
    limit:
      "Protótipo demonstrativo, sem contratação de energia nem upload de dados sensíveis de clientes reais.",
    links: [{ label: "Abrir comparador", href: "/diagnostico" }],
  },
];

export interface ArtifactCard {
  status: PublicStatus;
  title: string;
  description: string;
  links: ChangelogLink[];
}

export const VERIFIED_ARTIFACTS: ArtifactCard[] = [
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Brandbook e sistema visual",
    description:
      "Identidade, tokens, componentes demonstrativos, assets e documentação estão disponíveis no brandbook.",
    links: [{ label: "Abrir brandbook", href: "/brandbook.html", external: true }],
  },
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Backlog acadêmico",
    description:
      "A superfície documenta seis épicos e 28 histórias. Ela é evidência de especificação, não de execução do produto.",
    links: [{ label: "Abrir backlog", href: `${REPO_BLOB_URL}/academico/backlog/backlog.html`, external: true }],
  },
  {
    status: { label: "Protótipo validado localmente", tone: "prototype" },
    title: "Motion 3D procedural",
    description:
      "Seis estados morfológicos, timeline, scrubber e interação responsiva foram registrados no commit `36d1bbc`. O verso da forma segue uma interpretação visual.",
    links: [{ label: "Ver motion", href: `${REPO_BLOB_URL}/academico/motion/motion-3d.html`, external: true }],
  },
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Apresentações acadêmicas",
    description:
      "Decks web preservados para o plano de projeto e para Projetos Empreendedores. Não representam um painel operacional.",
    links: [
      { label: "Plano de projeto", href: `${REPO_BLOB_URL}/academico/decks/presentation.html`, external: true },
      { label: "Empreendedores", href: `${REPO_BLOB_URL}/academico/decks/presentation-empreendedores.html`, external: true },
    ],
  },
];

export const VERSION_LIMITS: ReadonlyArray<{ title: string; items: string[] }> = [
  {
    title: "Produto e dados",
    items: [
      "O fluxo público atende Grupo A e Grupo B e mostra a economia antes de pedir contato, com upload S3 privado (até 3 MB), OCR validado sem fallback falso, digitação manual, rascunho salvo no navegador e dimensionamento solar por satélite PVGIS (BrasilAPI/Nominatim).",
      "Diagnósticos reais, telemetria de funil, parceiros em verificação KYC e 248 tarifas vigentes de 10 distribuidoras da ANEEL já operam em PostgreSQL na Railway.",
      "Os cálculos são determinísticos sobre tarifas homologadas e dados de satélite, mas ainda não substituem proposta comercial vinculante de comercializadora.",
    ],
  },
  {
    title: "Mercado e operação",
    items: [
      "Não há clientes pagantes, pilotos contratados ou tração recorrente declarados.",
      "Comercializadoras e usinas já podem se cadastrar em /parceiros para passar por KYC e homologação no portal Admin.",
      "Não há contratação, assinatura, pagamento ou troca automática na distribuidora sem etapa humana/concierge.",
    ],
  },
  {
    title: "Confiança",
    items: [
      "A área logada usa sessão HMAC-SHA256 em cookie HttpOnly, middleware RBAC e Magic Link via Resend; login demo sem senha é bloqueado em produção (`DEMO_DATA_ONLY=false`).",
      "Headers sintéticos x-organization-id são bloqueados em produção na API NestJS; RLS e auditoria append-only (`audit_trail`) operam no PostgreSQL.",
      "Os 4 portais carregam e persistem diretamente no PostgreSQL quando `DATABASE_URL` está configurada, exibindo estado vazio honesto enquanto não há registros.",
    ],
  },
  {
    title: "Modelo econômico",
    items: [
      "Sem spread oculto nas transações.",
      "Taxas e preços continuam hipóteses até decisão explícita.",
      "Posição em ranking não deve ser comprada.",
    ],
  },
];

export const VALIDATION_QUESTION = {
  kicker: "Pergunta para validação com PMEs",
  question:
    "Antes de comparar propostas, qual evidência faria você confiar que a sua fatura foi entendida corretamente?",
  context:
    "Queremos testar se a revisão dos dados de consumo e custo reduz insegurança antes do diagnóstico — e quais campos precisam de explicação, correção ou confirmação humana.",
};
