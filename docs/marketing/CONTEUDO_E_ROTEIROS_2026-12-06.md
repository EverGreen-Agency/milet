# Conteúdo Público & Roteiros de Vídeo — Milet (`#008` e `#009`)
**Data:** 6 de dezembro de 2026  
**Marco coberto:** Fim do fallback fake no diagnóstico, S3 + Postgres + Resend reais, 248 tarifas vigentes de 10 distribuidoras da ANEEL (`dadosabertos.aneel.gov.br`), Magic Link de uso único, telemetria de funil e portais conectados.  
**Regra de voz da marca:** Transparência radical, zero promessa de "desconto garantido" ou "sem burocracia", distinguir claramente o que já está no ar do que ainda é protótipo/próximo passo.

---

## 1. Posts Prontos por Canal

### 1.1 X / Twitter (Thread técnica de Build in Public · 6 posts)

```text
1/6 Hoje demos um passo que dói no ego, mas salva o produto: matamos quase todo o código "de fachada" do Milet.

No papel parecia pronto; na auditoria, vimos leads que não salvavam, OCR com fallback falso e portais só em memória.

Eis o que colocamos no ar de verdade hoje 🧵⚡
```

```text
2/6 Primeiro: o fluxo de fatura (/diagnostico).

- Upload real para bucket S3 privado com assinatura SigV4
- Se o OCR multimodal falhar, NUNCA mais mostramos dados falsos de exemplo: o usuário recebe erro honesto e pode preencher manualmente
- Nosso motor próprio valida a matemática da conta (tarifa implícita R$/kWh e demanda Grupo A)
```

```text
3/6 Segundo: dados oficiais da ANEEL em produção.

A API de Dados Abertos da ANEEL dava timeout da região US-East da Vercel. Sincronizamos 248 tarifas vigentes de 2026 das 10 maiores distribuidoras (Cemig, Enel SP/Eletropaulo, CPFL, Light, Copel, Celesc, Neoenergia...) direto no Postgres da Railway.

Resposta em ~30ms direto da resolução homologatória vigente.
```

```text
4/6 Terceiro: segurança e portais multi-tenant.

- Login demo sem senha agora é bloqueado em produção (HTTP 403)
- Entrou Magic Link de uso único via Resend (TTL 15 min)
- Quem envia um diagnóstico já é provisionado para acessar seu Portal do Consumidor
- Ações dos 4 portais gravam trilha auditável SHA-256 no Postgres
```

```text
5/6 Quarto: telemetria sem invadir privacidade.

Medimos só após opt-in explícito (LGPD): em qual das 5 etapas a PME abandona, qual distribuidora mais dá erro de leitura e quais campos o cliente corrigiu na conferência.

Sem mandar CNPJ, e-mail ou valor de fatura para ferramenta de analytics.
```

```text
6/6 O que ainda falta (sem maquiagem):
- Abrir fluxo explícito de Grupo B (baixa tensão / GD) na entrada
- Listar múltiplas usinas e ofertas vinculantes de comercializadoras dentro dos portais
- Integrar irradiação solar (PVGIS/NASA/satélite) para simular usina própria

Acompanhe aberto em:
https://milet.vercel.app/build-in-public
https://milet.vercel.app/roadmap
```

---

### 1.2 Threads (Mais direto, conversacional, sem jargão pesado)

**Post 1 (História + dor real de PME):**
```text
Você já tentou entender a conta de luz da sua empresa e sentiu que precisava de um tradutor?

TUSD, TE, demanda contratada, bandeira, Fio B... E quando você pede uma cotação no Mercado Livre de Energia, cada fornecedor manda uma planilha diferente para dificultar a comparação.

Estamos construindo o Milet para colocar todas as propostas na mesma régua — sem comissão escondida.

Hoje conectamos as tarifas oficiais de 2026 das 10 maiores distribuidoras do Brasil direto no sistema. Se quiser testar enviando uma conta (ou usando os exemplos prontos) e dizer onde ainda confunde:
https://milet.vercel.app/diagnostico ⚡
```

**Post 2 (Bastidores honestos · Build in Public):**
```text
Lição dura de quem está tirando um SaaS do papel:

Um protótipo bonito com dados falsos serve para apresentação. Para usuário real, é armadilha.

Passamos o fim de semana arrancando mocks do Milet:
- Fatura real agora sobe para storage privado e valida a matemática da conta
- Leads vão direto para PostgreSQL + confirmação por e-mail
- Portais agora usam Magic Link (sem senha falsa de demo em produção)

Ainda falta muita coisa (como cálculo de usina solar própria via satélite e abertura para contas menores do Grupo B), mas o núcleo já é real. O roadmap inteiro está aberto aqui: https://milet.vercel.app/roadmap
```

---

### 1.3 Reddit (Sem autopromoção direta — foco em aprendizado técnico e validação)

> [!TIP]
> **Regra de ouro no Reddit (`r/empreendedorismo`, `r/brdev`, `r/brasil`):** nunca jogue link seco vendendo o produto na primeira frase. Conte o problema técnico ou de negócio que você enfrentou e peça crítica real.

#### Opção A · `r/brdev` (Foco em engenharia, PostgreSQL, ANEEL, OCR e auditoria de IA)
**Título:** `Auditei meu próprio MVP feito com ajuda de IA e descobri que metade era fachada — como transformamos um protótipo em produto real com Next.js, Postgres e dados abertos da ANEEL`

```markdown
Fala pessoal, queria compartilhar um choque de realidade que talvez ajude quem está usando agentes de IA (Claude/Gemini/Codex) para acelerar projetos.

Estava tocando um projeto de inteligência energética para PMEs (leitura de faturas de energia, comparação de Mercado Livre e Geração Distribuída). Nas sessões anteriores, a interface ficou bem polida e os testes unitários passavam. Quando parei para auditar o fluxo real de ponta a ponta antes de divulgar, descobri que:

1. A rota de cadastro retornava `201 Created`, mas não salvava no banco nem mandava e-mail.
2. A rota de OCR com Gemini tinha um `fallback` silencioso: se a API falhasse, devolvia os dados de uma "Padaria Horizonte" fictícia com confiança 0.98.
3. O login dos portais aceitava `{ role: "ADMIN" }` sem senha em produção.

O que fizemos para limpar isso sem inflar a stack (zero dependências npm novas):
- **Storage + OCR honesto:** Upload com assinatura AWS SigV4 direto para bucket S3 privado. Removemos qualquer fallback falso: se a extração multimodal falhar ou a tarifa implícita (`R$/kWh`) não fechar matematicamente no nosso validador puro em TypeScript, a tela avisa o erro e libera edição manual.
- **Dados oficiais da ANEEL (`dadosabertos.aneel.gov.br`):** A API CKAN da ANEEL dava timeout partindo da Vercel (US-East) e por padrão ordena pelos registros mais antigos de 2013. Filtramos `DscBaseTarifaria = 'Tarifa de Aplicação'` + `DscDetalhe = 'Não se aplica'`, ordenamos por `DatInicioVigencia desc` e sincronizamos as 248 tarifas vigentes de 2026 das 10 maiores distribuidoras (Cemig, Enel SP/Eletropaulo, CPFL, Light, Copel, etc.) no PostgreSQL da Railway.
- **Segurança & LGPD:** Bloqueamos login demo em produção, colocamos Magic Link de uso único (token SHA-256 no Postgres + Resend) e separamos telemetria de funil anônima atrás de opt-in explícito.

**Aprendizado:** Se você pedir "faz o fluxo X funcionar" para uma IA sem cobrar *"onde isso persiste e qual o caminho de falha?"*, ela otimiza para o caminho feliz visual.

Alguém aqui já lidou com extração de faturas brasileiras (NFCom/PDF escaneado) ou com a API CKAN da ANEEL? Estou avaliando se vale manter só LLM multimodal com validação matemática no início e só criar parsers determinísticos quando tivermos volume nas 3-5 distribuidoras campeãs. O que acham?
```

#### Opção B · `r/empreendedorismo` (Foco na dor de PMEs com conta de luz e transparência)
**Título:** `Por que é quase impossível para uma PME comparar duas propostas do Mercado Livre de Energia sem cair em pegadinha (e o que aprendemos estruturando isso)`

```markdown
Conversando com donos de padaria, clínica e pequenas indústrias sobre conta de energia (especialmente Grupo A, acima de ~R$ 10 mil/mês), o padrão se repete: todo mundo sabe que dá para economizar migrando para o Mercado Livre ou Geração Distribuída, mas quase ninguém confia em quem está vendendo.

O motivo principal é que cada fornecedor apresenta a economia de um jeito:
- Um mostra desconto só sobre a parcela de **Energia (TE)** e omite que você continua pagando **Fio/Distribuição (TUSD)** para a concessionária.
- Outro não inclui o custo de **garantia bancária / caução** na primeira página.
- Outros escondem o spread na tarifa em vez de abrir qual é a remuneração de quem intermediou.

Estamos validando uma ferramenta aberta que lê a conta, puxa a tarifa homologada vigente da distribuidora na ANEEL e coloca todas as rotas (Mercado Livre vs. GD) na mesma régua de **custo total mensal**.

Sem spam de venda aqui — minha dúvida genuína para quem já migrou a empresa ou recebeu propostas recentemente: **qual foi a cláusula, cobrança ou dúvida que mais deu insegurança na hora de assinar?** (Fidelidade, garantia, medo de ficar sem luz, Fio B?)
```

---

### 1.4 LinkedIn (Posicionamento B2B / Produto / Arquitetura)

```text
Entre um protótipo bonito e um produto em produção existe uma distância perigosa: os dados falsos que ficam escondidos no código.

Nas últimas entregas da Milet, decidimos auditar tudo antes de abrir para mais empresas — e substituímos simulações por operação real:

1. Tarifas vigentes da ANEEL em produção: conectamos os Dados Abertos da ANEEL e sincronizamos 248 registros tarifários vigentes de 2026 das 10 maiores distribuidoras (Cemig, Enel SP, CPFL, Light, Copel, Celesc, Neoenergia e EDP) direto no PostgreSQL.
2. Fim do "fallback silencioso" no OCR: a leitura da fatura tem checagem matemática determinística. Se um documento estiver ilegível, o sistema assume o limite e abre conferência manual — nunca inventa número.
3. Segurança e rastreabilidade: upload de faturas em bucket S3 privado, autenticação por Magic Link de uso único e trilha de auditoria persistida em banco.
4. Funil instrumentado sob LGPD: medição por etapa (somente com consentimento) para descobrir onde o empresário trava e quais distribuidoras exigem ajuste no leitor.

Ainda temos passos claros pela frente (como dimensionamento solar local via satélite e abertura para clientes do Grupo B / baixa tensão). Mas a regra continua intacta: transparência radical sobre o que já opera e o que ainda está em construção.

Acompanhe em tempo real no Build in Public e no Roadmap aberto:
https://milet.vercel.app/build-in-public
https://milet.vercel.app/roadmap

#Energia #MercadoLivreDeEnergia #BuildInPublic #ProdutoDigital #EngenhariaDeSoftware #PME
```

---

## 2. Roteiros de Vídeo & Canal Dark (Atualizações `#008` e `#009`)

### Roteiro 1 · Short / Reels / TikTok (45–55s) — *"A armadilha oculta na proposta de energia"*
- **Formato:** Canal Dark (motion minimalista com fundo escuro/âmbar Milet, zoom na tela real do `/diagnostico`, legendas dinâmicas grandes, narração direta).
- **Hook (0:00–0:05):** *"Você recebeu uma proposta prometendo 25% de desconto na conta de luz da sua empresa? Cuidado com o que está fora da conta."*
- **Desenvolvimento (0:05–0:32):**
  - **Na tela:** Gráfico empilhado de decomposição da Etapa 4 do Milet (Energia, Fio TUSD, Tributos, Bandeiras).
  - **Fala:** *"Muita proposta mostra desconto só em cima da energia pura. Só que todo mês você continua pagando o fio da distribuidora, tributos e, às vezes, garantia bancária. No papel parece 25%. No boleto final, cai para 10% ou menos."*
- **Prova do Produto (0:32–0:45):**
  - **Na tela:** Tela da Etapa 5 do `/diagnostico` mostrando Custo Total Mensal lado a lado + badge `Referência Oficial ANEEL`.
  - **Fala:** *"Por isso conectamos as tarifas oficiais de 2026 da ANEEL direto no Milet. Você sobe a fatura e vê o custo total na mesma régua — com nossa taxa explícita, sem comissão escondida."*
- **CTA (0:45–0:52):** *"Link na bio para testar com a sua fatura ou com os casos de exemplo."*

---

### Roteiro 2 · Short / Reels (50s) — *"Auditei meu SaaS feito com IA e tirei tudo que era fake"* (Para público Tech / Founders / Canal Dark de Dev)
- **Hook (0:00–0:05):** *"Um alerta para quem está construindo SaaS com IA: quase publiquei um produto onde o login admin não tinha senha."*
- **Desenvolvimento (0:05–0:35):**
  - **Na tela:** Cortes rápidos de código/terminal (`git diff`, tabela `aneel_tariffs` com 248 linhas, tela `/login` com Magic Link).
  - **Fala:** *"Quando fiz a auditoria real do Milet, descobri 3 bombas: leads que davam sucesso na tela sem salvar no banco, OCR que voltava dado falso se a API falhasse e rotas demo abertas. Em um fim de semana trocamos tudo: S3 privado, Postgres real, Magic Link sem senha falsa, 248 tarifas oficiais da ANEEL sincronizadas e 116 testes com 100% de cobertura."*
- **CTA (0:35–0:50):** *"Todo o processo — inclusive o que ainda falta construir — está aberto no nosso Build in Public. O link está no perfil."*

---

### Roteiro 3 · Vídeo YouTube / Canal Dark (4–5 min) — *"Como ler qualquer conta de luz empresarial (Grupo A) e não cair em proposta maquiada em 2026"*
- **Objetivo:** Educar empresários e gerar tráfego orgânico contínuo para `/diagnostico` e `/build-in-public` (vídeo evergreen, sem cara na câmera).
- **Estrutura de Blocos:**
  1. **`0:00 – 0:35` · Gancho + Promessa Honesta:** Por que 70%+ das empresas que chegam no Mercado Livre se perdem na hora de comparar duas propostas diferentes. Mostrar exemplo real de fatura de ~R\$ 10.920/mês.
  2. **`0:35 – 1:45` · Anatomia da Fatura (Grupo A vs. Grupo B):** Explicar visualmente com cards da UI Milet: o que é **kWh (consumo)**, o que é **demanda contratada (kW)**, diferença entre **TE (Energia)** e **TUSD (Fio)**, e por que a **Resolução Homologatória da ANEEL** de cada distribuidora (Cemig, Enel SP, CPFL, Light) muda o jogo.
  3. **`1:45 – 3:05` · As 3 Rotas Possíveis Hoje:**
     - *Mercado Livre Varejista* (Grupo A — liberdade de escolha hoje);
     - *Geração Distribuída Compartilhada* (créditos solares sem obra, explicando o impacto do **Fio B da Lei 14.300** em 2026 = 60%);
     - *Usina Própria* (exige análise de telhado, sombreamento e insolação da região — mostrar transparência dizendo que essa etapa ainda entra via satélite/PVGIS no roadmap).
  4. **`3:05 – 4:10` · Demonstração Real no Milet (Passo a Passo sem corte fake):**
     - Abrir `https://milet.vercel.app/diagnostico`;
     - Subir uma das amostras B2B ou fatura real -> Conferir no **Passaporte Energético** -> Mostrar o card **Referência Oficial ANEEL** -> Comparar os cenários na Etapa 5 pelo **Custo Total All-In**.
  5. **`4:10 – 4:45` · Encerramento + Transparência:** Mostrar `/roadmap` e `/build-in-public`, convidar empresários para testar e comentar quais distribuidoras querem ver detalhadas no próximo vídeo.

---

## 3. Ideias de Pauta Recorrente (Série Build in Public & Energia)

1. **"Quanto custa de verdade o kWh na Enel SP vs. CPFL vs. Cemig em 2026?"** (usando os números reais recém-ingeridos da tabela `aneel_tariffs`!).
2. **"Lei 14.300 em 2026 (60% do Fio B): ainda vale a pena entrar em consórcio solar?"** (usando a lógica de `getFioBPercentage(2026)` do `matching-engine.ts`).
3. **"Por que o consumidor residencial (Grupo B) só vai escolher fornecedor no Mercado Livre em 2027/2028 — e o que fazer até lá"** (Decreto 13.097/2026).
4. **"Como estamos ligando dados de satélite gratuitos (PVGIS + NASA) para dimensionar usina solar sem vendedor empurrando kit"** (próximo episódio quando implementarmos a API solar!).
