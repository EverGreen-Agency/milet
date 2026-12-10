# Matriz de Tarefas: Plataforma Multitenant de Portais (tasks.md)

Este documento lista as tarefas ordenadas em **fatias verticais (tracer bullets)** com dependências e testes acoplados.

---

## Bloco 1: Infraestrutura e Roteamento Vercel (Concluído)

- [x] **1.1 Correção do Roteamento na Vercel e Página 404**
  - [x] 1.1.1 Configurar `"framework": "nextjs"` em `vercel.json` para forçar o build runner correto na Vercel.
  - [x] 1.1.2 Implementar página 404 de alto padrão com design system Milet em `src/app/not-found.tsx`.
  - [x] 1.1.3 Validar suíte de testes `npm test`, checagens estáticas e build completo do Next.js.

---

## Bloco 2: Contratos & Domínio de Matching (Concluído)

- [x] **2.1 Motor de Matching e Scoring de Viabilidade**
  - [x] 2.1.1 Escrever cenários de teste BDD em `src/domain/matching-engine.test.ts` (Regra: cruzamento de submercado, demanda mínima e modalidade GD vs ACL).
  - [x] 2.1.2 Implementar o serviço de matching puro em `src/domain/matching-engine.ts`.
  - [x] 2.1.3 Adicionar DTOs e tipos TypeScript em `packages/contracts/src/portals.ts`.

---

## Bloco 3: Camada de Acesso & RBAC (Protótipo protegido + trava de produção)

- [x] **3.1 Guardião de Autenticação e Sessão Multitenant**
  - [x] 3.1.1 Escrever testes unitários em Vitest para validação de RBAC (`CONSUMIDOR`, `COMERCIALIZADORA`, `USINA`, `ADMIN`).
  - [x] 3.1.2 Implementar middleware / decorador de sessão com controle de roles e tenant ID (`src/middleware.ts` + `src/lib/portal-auth.ts`).
  - [x] 3.1.3 Criar layout base `/src/app/portal/layout.tsx` com navegação contextual por papel.
  - [x] 3.1.4 Bloquear login demonstrativo sem senha quando `NODE_ENV=production` e `DEMO_DATA_ONLY=false`.
  - [x] 3.1.5 Substituir perfis demo por Magic Link (Resend) persistido no PostgreSQL (`portal_users`, `portal_magic_links`).

---

## Bloco 4: Portais Especializados (Conectados via `/api/portal/data` e `/api/portal/actions` ao PostgreSQL)

- [x] **4.1 Portal do Consumidor (`/portal/consumidor`)**
  - [x] 4.1.1 Criar página de resumo de faturas e status de migração.
  - [x] 4.1.2 Conectar visualizador de economia e histórico com o `@milet/domain`.
  - [x] 4.1.3 Adicionar fluxo de aceite e seleção de proposta persistida (`select_proposal`).
  - [x] 4.1.4 Conectar leitura/escrita real ao PostgreSQL (`public_intakes`, `energy_proposals`, `generation_assets` e `audit_trail`).

- [x] **4.2 Portal da Comercializadora (`/portal/comercializadora`)**
  - [x] 4.2.1 Criar mesa de leads qualificados com mascaramento LGPD e `baselineTotalBrl` real.
  - [x] 4.2.2 Implementar formulário de envio de proposta de energia com pricing dinâmico.
  - [x] 4.2.3 Persistir propostas em `energy_proposals`, listar histórico enviado e registrar em `audit_trail`.

- [x] **4.3 Portal da Usina / Gerador (`/portal/usinas`)**
  - [x] 4.3.1 Criar formulário de cadastro de ativos de geração com validação `@milet/contracts`.
  - [x] 4.3.2 Implementar monitor multi-ativos de alocação de capacidade e histórico de cotas em `audit_trail`.
  - [x] 4.3.3 Persistir ativos e alocações em `generation_assets`.

- [x] **4.4 Console Backoffice Milet (`/portal/admin`)**
  - [x] 4.4.1 Painel consolidado com métricas, esteira concierge e telemetria de funil (`funnel_events`).
  - [x] 4.4.2 Visualizador da trilha de auditoria com hashes SHA-256.
  - [x] 4.4.3 Ler `public_intakes`, `portal_users`, `generation_assets`, `funnel_events` e persistir `update_user_role` e `homologate_asset` em PostgreSQL + `audit_trail`.

---

## Bloco 5: Abertura Pública Grupo B, Parceiros & Satélite Solar (Concluído)

- [x] **5.1 Fluxo Público Grupo A + Grupo B**
  - [x] 5.1.1 Habilitar seleção e exemplo comparativo Grupo A e Grupo B em `/` (`landing-hero.tsx`) e `/diagnostico` (`step-lead-triage.tsx`, `?perfil=grupo-b`).
- [x] **5.2 Auto-cadastro de Parceiros (`/parceiros` + `POST /api/partners`)**
  - [x] 5.2.1 Permitir cadastro de Comercializadoras e Usinas GD com status `Pendente KYC`, notificação Resend e homologação em `/portal/admin`.
- [x] **5.3 Dimensionamento Solar por Satélite (`src/lib/solar-sizing.ts` + `GET /api/solar`)**
  - [x] 5.3.1 Integrar geocodificação gratuita (BrasilAPI CEP / Nominatim OSM) e irradiância real via PVGIS (Comissão Europeia) na Etapa 4 do diagnóstico.

---

## Bloco 6: Usabilidade do Piloto (Concluído)

- [x] **6.1 Dados reais separados dos exemplos**
  - [x] 6.1.1 Iniciar `/diagnostico` com a fatura vazia, rejeitar faturas `fixture-*` em `POST /api/intakes` (`SAMPLE_INVOICE`) e remover valores inventados nos campos vazios.
- [x] **6.2 Continuidade da jornada**
  - [x] 6.2.1 Salvar rascunho no navegador por 7 dias (`src/lib/diagnostic-draft.ts`) com aviso de retomada e bloqueio de etapas não alcançadas no stepper.
  - [x] 6.2.2 Levar o cliente ao portal após o envio: tela de sucesso, link no e-mail de confirmação e `/login?email=` com Magic Link em destaque.
- [x] **6.3 Funil com a economia antes do cadastro**
  - [x] 6.3.1 Reordenar as etapas para Fatura → Conferência → Diagnóstico → Propostas → Contato (`step-lead-triage.tsx` como etapa final).
  - [x] 6.3.2 Permitir digitação manual de valor, consumo e mês para quem está sem a fatura (`normalizeInvoicePeriod`).
- [x] **6.4 Portal do Consumidor e acessibilidade**
  - [x] 6.4.1 Exibir a linha do tempo do caso em linguagem de PME (`src/domain/case-progress.ts`) e estado vazio para quem ainda não enviou conta.
  - [x] 6.4.2 Tornar os cartões de proposta navegáveis por teclado (`role="radiogroup"`).
