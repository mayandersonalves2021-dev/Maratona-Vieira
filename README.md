# Giro Operacional

Plataforma full-stack de comunicação operacional, engajamento de equipe e inteligência de perdas para o varejo alimentar/atacarejo, projetada para operar acoplada ao sistema interno/PDV da loja (sem necessidade de QR Codes físicos ou aplicativos externos).

---

## Avaliação Rápida para Jurados (1 Clique — Sem Instalar Banco ou Java)

Para facilitar a avaliação no notebook dos jurados sem nenhuma configuração técnica, disponibilizamos um **executável portátil para Windows** que já embute **Frontend + Backend Spring Boot + Java Runtime + Banco de Dados H2 em memória** com todos os dados iniciais de demonstração.

### Opção 1 — Executável Windows Portátil (Recomendado — Zero Instalação)
1. Baixe **`GiroOperacional-Windows-x64.zip`** na última release:
   👉 **[Baixar GiroOperacional-Windows-x64.zip (GitHub Releases)](https://github.com/mayandersonalves2021-dev/Maratona-Vieira/releases/latest)**
2. Extraia o arquivo `.zip` em qualquer pasta do notebook.
3. Dê um duplo clique em **`GiroOperacional.exe`** (dentro da pasta `GiroOperacional`).
   * *Se o Windows exibir o alerta azul do SmartScreen ("O Windows protegeu o computador"), clique em **Mais informações** → **Executar assim mesmo** (o alerta ocorre apenas porque o executável de hackathon não possui certificado digital pago).*
4. Em poucos segundos, o navegador abrirá automaticamente em **`http://localhost:8080/`** com **`API Conectada`** e os dados de demonstração já populados.
5. Para encerrar o sistema ao final da avaliação, basta fechar a janela preta do terminal do `GiroOperacional.exe`.

### Opção 2 — Script 1 Clique (Windows / Mac / Linux com Java 21+)
Clonando o repositório, basta executar o script na raiz do projeto (sobe Front + Back + Banco H2 embutido na porta `8080` e abre o navegador):
* **Windows:** duplo clique em [`iniciar-giro.bat`](iniciar-giro.bat)
* **Linux / macOS:** `./iniciar-giro.sh`

---

## Roteiro Rápido de Avaliação (2 Minutos)

Ao abrir `http://localhost:8080/`, você verá a tela de **Seleção de Perfil**:

1. **Entrar como Colaborador (ex.: Padaria ou Frios):**
   * Abre direto na **1ª aba — Jornal da Loja**, com badge verde de não lidos (`3`) estilo WhatsApp.
   * Clique em qualquer publicação para abrir a leitura completa (título, rastreabilidade de qual tarefa originou o comunicado, descrição e foto) e ver o contador de não lidos diminuir em tempo real.
   * Navegue pelas abas **2. Logística & Insumos**, **3. Suporte Operacional**, **4. Feedbacks & Demanda** e **5. Melhorias Contínuas** para reportar um item ou apoiar uma sugestão.
   * Troque o setor no cabeçalho (ex.: `Padaria` → `Frios`) e reporte o mesmo item para ver o **agrupamento multi-setor** e o **escalonamento automático para N2 Gerência**.
   * Selecionando **Entrada (`Roberto Lima — Supervisor`)**, aparece o botão **"Enviar Urgência à Gerência"** nos chamados abertos.
2. **Entrar como Gerência (`Fernanda Souza`):**
   * O painel já abre com **7 chamados** nos 4 módulos e os **4 KPIs Executivos** populados pela API real:
     * **Perda Diária Estimada** vs. **Custo de Reposição**
     * **Receita Protegida no Mês** (saldo líquido dos chamados resolvidos)
     * **Escalados N2/N3** (chamados multi-setor ou com urgência do supervisor no topo)
   * Clique em **Liberar Compra Agora** / **Aprovar e Concluir** em um chamado aberto: os KPIs recalculam ao vivo e aparece o pop-up **"Publicar no Jornal da Loja?"** já pré-vinculado à tarefa resolvida para avisar toda a equipe.

---

## Visão Geral da Solução

O **Giro Operacional** conecta a equipe de ponta à liderança da loja para reduzir atritos operacionais (filas, ruptura de gôndola e falta de insumos), fechar o ciclo de comunicação via **Jornal da Loja** e traduzir o tempo de resolução em impacto financeiro no PDV.

### 5 Abas / Módulos do Colaborador

| Aba | Responsabilidade | Regra Principal |
| :--- | :--- | :--- |
| **1. Jornal da Loja** | Feed de comunicados e melhorias concluídas pela gestão com foto, descrição e rastreabilidade da tarefa de origem. | Badge numérico de não lidos por usuário; criação/edição restrita a `SUPERVISOR`, `GERENTE` e `DIRETOR`. |
| **2. Logística & Insumos** | Reporte rápido de falta de materiais (tigela, bandeja, papel filme, sacola) e ruptura na gôndola. | Deduplicação automática por `(modulo, item_chave, status != RESOLVIDO)` com soma por setor. |
| **3. Suporte Operacional** | Alertas de filas longas, poucos caixas abertos, equipamentos parados e gargalos na entrada. | Prioridade imediata com SLA curto (15 min) e alerta para supervisão/gerência. |
| **4. Feedbacks & Demanda** | Registro do que o cliente pediu e não encontrou no salão + pulso rápido de sobrecarga. | Demanda qualitativa para Compras e escala (não infla perda financeira de ruptura PDV). |
| **5. Melhorias Contínuas** | Sugestões práticas enviadas pela equipe com apoio/votos e retorno da liderança. | 1 voto único por colaborador (`melhorias_votos`) + trilha transparente de status. |

### Diferenciais Técnicos

1. **Agrupamento Multi-Setor & Urgência do Supervisor:** Consolida reportes equivalentes em um único chamado pai (`chamados_agrupados`) com contagem por setor (`ocorrencias_setor`). A supervisão pode sinalizar urgência grave para destacar o item no topo do Painel Gerencial.
2. **Status & Escalonamento SLA:** Fluxo transparente (`REPORTADO` → `EM_ACAO` → `RESOLVIDO`) com job agendado (`@Scheduled` a cada 60s) e escalonamento automático (`N1_SUPERVISOR` → `N2_GERENCIA` → `N3_DIRETORIA`) por SLA ou ao atingir `>= 2` setores distintos.
3. **Termômetro Perda vs. Ganho (Regra Unificada Backend = Frontend):**
   * Aplicado somente aos módulos operacionais com impacto direto no PDV (`LOGISTICA_INSUMOS` e `SUPORTE_OPERACIONAL`); `FEEDBACK_DEMANDA` e `MELHORIAS_CONTINUAS` exibem bloco qualitativo (`R$ 0,00`).
   * **Horas efetivas:** janela limitada a 1 turno comercial (`mín. 1,00 h`, `máx. 8,00 h`); ao resolver, o tempo congela pelo `historico_status`.
   * **Cálculo multi-setor (soma dos setores únicos afetados):**
     ```text
     Perda Estimada (R$)   = Σ (Venda Média/Hora_setor × Horas Efetivas × Fator Impacto_setor)
     Custo de Reposição    = Σ (Custo Insumo Ref_setor)
     ROI Multiplicador     = Perda Estimada / Custo de Reposição
     Receita Protegida     = max(0, Perda Estimada − Custo de Reposição)  [quando RESOLVIDO]
     ```

---

## Arquitetura e Stack Tecnológica

```text
giro-operacional-web/ (HTML Partials + Tailwind + CSS em camadas + JS ES Modules)
        │  (embarcado automaticamente em static/ na porta 8080 ou servido via :5500)
        │  HTTP / JSON (Authorization: Bearer <token>)
        ▼
giro-operacional-api/ (Java 21 + Spring Boot 3.4.3 + Spring Security + JPA)
        │
        ├── Modo Produção / Dev: PostgreSQL + Flyway (V1..V4)
        └── Modo Avaliação (--spring.profiles.active=demo): Banco H2 embutido + DemoDataSeeder
```

### Estrutura do Repositório

```text
Maratona-Vieira/
├── README.md
├── iniciar-giro.bat                 # Atalho 1-clique Windows (modo demo H2 + porta 8080)
├── iniciar-giro.sh                  # Atalho 1-clique Linux/macOS (modo demo H2 + porta 8080)
├── giro-operacional-api/            # Backend REST (Java 21 / Spring Boot 3.4.3)
│   ├── pom.xml                      # Copia giro-operacional-web para static/ automaticamente
│   ├── docker-compose.yml           # PostgreSQL 16 local opcional
│   └── src/
│       ├── main/java/br/com/giro/operacional/
│       │   ├── config/              # CORS, Scheduling, OpenAPI, DemoDataSeeder e DemoBrowserLauncher
│       │   ├── security/            # Autenticação stateless Bearer e matriz de permissões
│       │   ├── domain/              # Entidades JPA e enums de domínio
│       │   ├── repository/          # Repositórios Spring Data JPA
│       │   ├── dto/                 # Contratos de request e response JSON
│       │   ├── service/             # Regras de negócio, SLA job e cálculo financeiro
│       │   ├── controller/          # Endpoints REST (/api/...)
│       │   └── exception/           # Exceções de domínio e GlobalExceptionHandler
│       ├── main/resources/
│       │   ├── application.yml      # Perfil padrão (PostgreSQL + Flyway)
│       │   ├── application-demo.yml # Perfil autônomo (H2 embutido, zero setup)
│       │   └── db/migration/        # Migrations Flyway (V1, V2, V3 e V4)
│       └── test/java/br/com/giro/operacional/
│
└── giro-operacional-web/            # Frontend Modular (HTML + Tailwind + ES Modules)
    ├── index.html                   # Seleção de perfil (Colaborador vs. Gerência)
    ├── colaborador.html             # Central do Colaborador (Jornal em 1ª aba + 4 módulos)
    ├── gerencia.html                # Painel Gerencial (Perda vs. Ganho, SLA e Jornal)
    ├── partials/                    # Header, Toast, Modal do Jornal e parciais de módulos
    └── assets/
        ├── css/                     # tokens.css, components.css e main.css
        └── js/
            ├── config/              # tailwind.config.js e env.js (auto-detecção /api)
            ├── services/            # apiClient, ocorrencias, chamados, dashboard, melhorias, jornal, urgencia
            ├── components/          # cardChamadoAgrupado, cardImpactoFinanceiro, cardJornal, modalJornal, toast
            ├── pages/               # colaboradorPage.js e gerenciaPage.js
            └── utils/               # loader.js e formatters.js
```

---

## API REST e Matriz de Segurança

| Rota | Método | Perfis Autorizados | Finalidade |
| :--- | :--- | :--- | :--- |
| `/api/me` | `GET` | `COLABORADOR`, `SUPERVISOR`, `GERENTE`, `DIRETOR` | Retorna usuário, setor e perfil do token ativo. |
| `/api/ocorrencias` | `POST` | `COLABORADOR`, `SUPERVISOR`, `GERENTE`, `DIRETOR` | Registra falta de insumo, alerta, feedback ou melhoria (com agrupamento). |
| `/api/chamados` | `GET` | `COLABORADOR`, `SUPERVISOR`, `GERENTE`, `DIRETOR` | Lista chamados agrupados e seus respectivos status. |
| `/api/melhorias/{id}/apoiar` | `POST` | `COLABORADOR`, `SUPERVISOR`, `GERENTE`, `DIRETOR` | Registra apoio único do colaborador em uma melhoria. |
| `/api/chamados/{id}/status` | `PATCH` | `SUPERVISOR`, `GERENTE`, `DIRETOR` | Atualiza status (`EM_ACAO` / `RESOLVIDO`) e grava auditoria/SLA. |
| `/api/chamados/{id}/impacto` | `GET` | `SUPERVISOR`, `GERENTE`, `DIRETOR` | Calcula perda financeira estimada vs. custo de reposição. |
| `/api/dashboard/executivo` | `GET` | `GERENTE`, `DIRETOR` | Consolida KPIs executivos, receita protegida e chamados escalados. |

Documentação interativa disponível em `http://localhost:8080/swagger-ui.html`.

---

## Execução com PostgreSQL (Desenvolvimento / Produção)

1. Suba um banco PostgreSQL (ou use `docker compose up -d` dentro de `giro-operacional-api/`) com o banco `giro_operacional`.
2. Execute a API em `giro-operacional-api/`:
   ```bash
   mvn spring-boot:run
   ```
   O Flyway aplicará automaticamente as migrations `V1` a `V4`:
   * **`V1__create_tabelas_core.sql`**: `setores`, `usuarios_integrados`, `chamados_agrupados`, `ocorrencias_setor`.
   * **`V2__create_sla_financeiro_votos.sql`**: `historico_status`, `metricas_pdv_setor`, `melhorias_votos`.
   * **`V3__seed_dados_iniciais_mvp.sql`**: 7 setores, 6 usuários/tokens de teste e métricas de PDV por setor.
   * **`V4__seed_chamados_demonstracao_mvp.sql`**: carga inicial idempotente de 7 chamados realistas (abertos, escalados N2, resolvidos com receita protegida, feedback e melhoria com votos).
3. Acesse diretamente em **`http://localhost:8080/`** (o build já embute o frontend em `static/`), ou sirva `giro-operacional-web/` separadamente na porta `5500` para desenvolvimento de interface.
