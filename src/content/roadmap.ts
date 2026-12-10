import { REPO_BLOB_URL, type PublicStatus } from "./status";

export interface RoadmapCard {
  status: PublicStatus;
  title: string;
  description: string;
  ids: string[];
  evidence: string;
}

export interface RoadmapLane {
  id: string;
  name: string;
  summary: string;
  cards: RoadmapCard[];
}

export const ROADMAP_UPDATED_AT = "10 dez 2026";

export const ROADMAP_INTRO =
  "“Agora” representa a frente priorizada no backlog consolidado. O diagnóstico público já atende Grupo A e Grupo B, mostra a economia antes de pedir contato e guarda o progresso no navegador, com upload S3, OCR validado sem fallback falso, persistência em PostgreSQL (`public_intakes`, `funnel_events`, `aneel_tariffs`), 248 tarifas vigentes da ANEEL, dimensionamento solar próprio via satélite PVGIS, onboarding de parceiros em `/parceiros`, Magic Link e os 4 portais conectados ao banco com 100% de cobertura V8 nos módulos testados; cotações vinculantes em operação com clientes pagantes seguem como próximo marco.";

export const ROADMAP_LANES: RoadmapLane[] = [
  {
    id: "agora",
    name: "Agora",
    summary: "P0 · 15 histórias candidatas",
    cards: [
      {
        status: { label: "Implementado no código", tone: "implemented" },
        title: "Entender o caso e revisar a fatura",
        description:
          "Descoberta inicial, upload S3 privado, leitura multimodal com checagem determinística sem fallback falso e conferência humana com medição de correções.",
        ids: ["EP-01", "F1.1", "F1.2", "US-001", "US-002", "US-003"],
        evidence:
          "fluxo público em `/diagnostico` conectado a S3, Gemini OCR validado, Postgres (`public_intakes` e `funnel_events`) e Resend, com digitação manual para quem está sem a fatura e rascunho retomável; aguarda validação com leads orgânicos.",
      },
      {
        status: { label: "Implementado no código", tone: "implemented" },
        title: "Diagnosticar e comparar alternativas",
        description:
          "Elegibilidade, linha de base com tarifas homologadas da ANEEL, cenários proporcionais à fatura real e comparação padronizada sem spread oculto.",
        ids: ["EP-02", "F2.1", "F2.2", "F2.3", "EP-03", "F3.1", "F3.2", "F3.3", "US-006", "US-007", "US-008", "US-009", "US-010", "US-012", "US-013"],
        evidence:
          "baseline com referência oficial ANEEL (`aneel_tariffs` para 10 distribuidoras), elegibilidade Grupo A/B e dimensionamento de usina própria via satélite PVGIS (`GET /api/solar`) ativos e testados em CI.",
      },
      {
        status: { label: "Implementado no código", tone: "implemented" },
        title: "Acompanhar a decisão com operação visível",
        description:
          "Checklist, linha do tempo, fila concierge, economia prevista versus realizada e trilha de auditoria persistida no banco.",
        ids: ["EP-04–EP-06", "F4.1", "F4.2", "F5.1", "F6.1", "F6.3", "US-016", "US-019", "US-021", "US-025", "US-027"],
        evidence:
          "portais Admin, Consumidor, Comercializadora e Usinas conectados ao PostgreSQL sem mocks residuais, linha do tempo do caso para o consumidor, onboarding `/parceiros` em verificação KYC, homologação de ativos e `audit_trail` imutável.",
      },
    ],
  },
  {
    id: "proximo",
    name: "Próximo",
    summary: "P1 · 10 histórias planejadas",
    cards: [
      {
        status: { label: "Planejado", tone: "planned" },
        title: "Memória, consentimento e escolha",
        description:
          "Contexto histórico, compartilhamento controlado, retorno do fornecedor, esclarecimentos e transparência da remuneração — sempre sem spread oculto.",
        ids: ["EP-01", "F1.3", "EP-03", "F3.1", "F3.3", "US-004", "US-005", "US-011", "US-014", "US-015"],
        evidence: "histórias no backlog; controles reais de acesso e consentimento ainda necessários.",
      },
      {
        status: { label: "Planejado", tone: "planned" },
        title: "Formalizar, alertar e conectar a oferta",
        description:
          "Resumo e versão contratual, alertas de pendência e vencimento, além de um portal dedicado ao fornecedor.",
        ids: ["EP-04", "F4.1", "F4.2", "EP-05", "F5.2", "EP-06", "F6.2", "US-017", "US-018", "US-020", "US-022", "US-026"],
        evidence: "escopo documentado; assinatura, mensageria e integrações não comprovadas.",
      },
    ],
  },
  {
    id: "explorando",
    name: "Explorando",
    summary: "P2 · 5 hipóteses",
    cards: [
      {
        status: { label: "Planejado", tone: "planned" },
        title: "Reavaliar quando o contexto mudar",
        description:
          "Monitorar sinais relevantes e permitir uma nova rodada de comparação somente com autorização do cliente.",
        ids: ["EP-05", "F5.2", "US-023", "US-024"],
        evidence: "hipótese de produto; gatilhos e regras atuais ainda precisam ser validados.",
      },
      {
        status: { label: "Planejado", tone: "planned" },
        title: "Coordenar um portfólio de unidades",
        description:
          "Consolidar oportunidades e riscos de múltiplas unidades consumidoras para apoiar priorização.",
        ids: ["EP-06", "F6.1", "US-028"],
        evidence: "especificação recuperada; implementação não verificada.",
      },
      {
        status: { label: "Explorando · depende do Open Energy", tone: "planned" },
        title: "Passaporte Energético por API",
        description:
          "Contadores, ERPs, EPCs e comercializadoras acessam por API apenas os dados que a empresa autorizar, com consentimento revogável.",
        ids: ["UC-28"],
        evidence:
          "hipótese de negócio; o Open Energy segue em discussão na ANEEL (CP 7/2025) e nenhuma integração com parceiros existe.",
      },
      {
        status: { label: "Explorando · veio de entrevista", tone: "planned" },
        title: "Conferir a economia de quem já tem solar",
        description:
          "Ler na fatura a energia injetada, a compensada e o saldo de créditos e comparar com a geração prometida no projeto. Depois, dados do inversor via parceiros de monitoramento.",
        ids: ["US-021"],
        evidence:
          "pedido de uma PME entrevistada em out/2026; a fatura lida hoje ainda não traz os campos de geração distribuída.",
      },
    ],
  },
];

// Visão pública da arquitetura: nível de produto, sem hosts, políticas ou endpoints internos.
export const ARCHITECTURE_LAYERS: ReadonlyArray<{ name: string; role: string; tech: string }> = [
  {
    name: "Site e portais",
    role: "O que cada pessoa vê. Não contém regra de negócio nem segredo.",
    tech: "Next.js · React · TypeScript",
  },
  {
    name: "API do produto",
    role: "Um único serviço, dividido em módulos com fronteiras explícitas: acesso, empresas, faturas, diagnóstico, propostas, contratos, auditoria.",
    tech: "NestJS · TypeScript · Railway",
  },
  {
    name: "Motor de cálculo",
    role: "Regras tarifárias puras e testáveis, compartilhadas por API e telas, sem depender de framework.",
    tech: "TypeScript puro",
  },
  {
    name: "Dados e documentos",
    role: "Cada organização só enxerga o que é seu, garantido no próprio banco. Faturas ficam em armazenamento privado.",
    tech: "PostgreSQL · armazenamento privado S3",
  },
  {
    name: "Processamento assíncrono",
    role: "Leitura de faturas, e-mails e integrações rodam fora da requisição, com nova tentativa e registro de falhas.",
    tech: "Worker dedicado · fila transacional",
  },
];

export interface PortalPlan {
  id: string;
  name: string;
  who: string;
  sees: string[];
  neverSees: string;
  roles: string[];
  status: PublicStatus;
}

export const PORTALS: PortalPlan[] = [
  {
    id: "consumidor",
    name: "Portal do consumidor",
    who: "Empresas do Grupo A: dono, financeiro e operações.",
    sees: [
      "Suas unidades consumidoras, faturas e diagnósticos.",
      "Propostas recebidas, comparadas pelo custo total.",
      "Contrato escolhido e economia prevista versus realizada.",
    ],
    neverSees: "Dados de outras empresas ou a margem negociada entre terceiros.",
    roles: ["Responsável", "Analista"],
    status: { label: "Protótipo · Código + CI", tone: "implemented" },
  },
  {
    id: "comercializadora",
    name: "Portal da comercializadora",
    who: "Comercializadoras de energia que querem atender PMEs.",
    sees: [
      "Demandas qualificadas com perfil de consumo.",
      "Identificação da empresa somente depois que ela autorizar.",
      "Suas propostas e sua carteira.",
    ],
    neverSees: "Propostas de concorrentes ou a posição comprada em ranking — ela não existe.",
    roles: ["Administrador", "Operador"],
    status: { label: "Protótipo · Código + CI", tone: "implemented" },
  },
  {
    id: "usina",
    name: "Portal da usina",
    who: "Geradores e consórcios de geração distribuída.",
    sees: [
      "Suas usinas e capacidade disponível.",
      "Alocação de créditos e clientes vinculados que autorizaram.",
    ],
    neverSees: "Clientes que não escolheram a usina.",
    roles: ["Administrador", "Operador"],
    status: { label: "Protótipo · Código + CI", tone: "implemented" },
  },
  {
    id: "backoffice",
    name: "Backoffice Milet",
    who: "Time Milet: operação, compliance e administração.",
    sees: [
      "Esteira operacional, aprovação de parceiros e pendências.",
      "Documentos de cliente apenas com justificativa registrada em auditoria.",
    ],
    neverSees: "Nada fora da trilha de auditoria: todo acesso deixa registro imutável.",
    roles: ["Operação", "Compliance (somente leitura)", "Administrador"],
    status: { label: "Protótipo · Código + CI", tone: "implemented" },
  },
];

export const ARCHITECTURE_PRINCIPLES: string[] = [
  "Permissão é decidida na API e reforçada no banco; a tela apenas esconde o que o usuário já não poderia ler.",
  "Toda pessoa pertence a uma organização com um papel. Sem organização, sem acesso.",
  "Comercializadoras e usinas recebem dados da empresa só após autorização explícita dela.",
  "Um serviço bem dividido antes de vários serviços: separamos módulos quando houver motivo medido, não por antecipação.",
];

export interface EvidenceCard {
  status: PublicStatus;
  title: string;
  description: string;
  links?: { label: string; href: string; external?: boolean }[];
}

export const CURRENT_EVIDENCE: EvidenceCard[] = [
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Presença pública e documentação",
    description:
      "Brandbook, apresentações, backlog acadêmico, PWA sintética, contratos e estas superfícies estão publicados com limites verificáveis.",
  },
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Fundação de runtime, RLS e banco em nuvem",
    description:
      "API NestJS, contratos, PostgreSQL 18 na Railway (migrações 001–010), auditoria append-only e suíte completa de testes (100% de cobertura V8 em 22 módulos de `src/`).",
    links: [
      { label: "Ver contrato da API", href: "/openapi/v1/openapi.json", external: true },
      { label: "Ler a evidência", href: "/build-in-public" },
    ],
  },
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Portais, Magic Link, Parceiros e RBAC multi-tenant",
    description:
      "Rotas `/parceiros`, `/login`, `/portal/consumidor`, `/portal/comercializadora`, `/portal/usinas` e `/portal/admin` protegidas por cookie HttpOnly (HMAC-SHA256), Magic Link via Resend e CRUD completo no PostgreSQL.",
    links: [{ label: "Acessar login dos portais", href: "/login" }],
  },
  {
    status: { label: "Protótipo", tone: "prototype" },
    title: "Laboratório de motion 3D",
    description:
      "Experiência procedural com seis estados, timeline e interação. É uma exploração de linguagem visual, não uma capacidade energética.",
    links: [{ label: "Abrir laboratório", href: `${REPO_BLOB_URL}/academico/motion/motion-3d.html`, external: true }],
  },
  {
    status: { label: "Implementado", tone: "implemented" },
    title: "Diagnóstico Grupo A/B com S3, OCR, ANEEL, PVGIS e Funil",
    description:
      "Jornada `/diagnostico` que mostra a economia antes de pedir contato, conectada ao S3 privado, Gemini OCR com checagem determinística (sem fallback falso), 248 tarifas vigentes da ANEEL, dimensionamento solar via satélite PVGIS, persistência em `public_intakes`, Resend e telemetria consentida.",
    links: [{ label: "Entrar no diagnóstico", href: "/diagnostico" }],
  },
  {
    status: { label: "Não validado", tone: "planned" },
    title: "Operação comercial e resultado validado",
    description:
      "Infraestrutura técnica completa está no ar, mas ainda não há clientes pagantes, contratos fechados em produção nem economia realizada medida em campo.",
  },
];
