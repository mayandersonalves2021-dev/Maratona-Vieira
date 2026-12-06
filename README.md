# Giro Operacional

Plataforma full-stack de comunicação operacional e inteligência de perdas para o varejo alimentar/atacarejo, projetada para operar acoplada ao sistema interno/PDV da loja (sem necessidade de QR Codes físicos ou aplicativos externos).

> **Status do repositório:** estrutura inicial (scaffold) de pastas e arquivos criada para Backend e Frontend; a implementação dos módulos está em andamento.

---

## Visão Geral da Solução

O **Giro Operacional** conecta a equipe de ponta à liderança da loja para reduzir atritos operacionais (filas, ruptura de gôndola e falta de insumos) e traduzir o tempo de resolução em impacto financeiro no PDV.

### 4 Módulos Operacionais

| Módulo | Responsabilidade | Regra Principal |
| :--- | :--- | :--- |
| **1. Logística & Insumos** | Reporte rápido de falta de materiais (tigela, bandeja, papel filme, plástico) e ruptura na gôndola. | Deduplicação automática por `(modulo, item_chave, status != RESOLVIDO)` com soma por setor. |
| **2. Suporte Operacional** | Alertas de filas longas, poucos caixas abertos, equipamentos parados e gargalos na entrada. | Prioridade imediata com SLA curto e alerta para supervisão/gerência. |
| **3. Feedbacks & Demanda** | Registro do que o cliente pediu e não encontrou no salão + pulso rápido de sobrecarga. | Agrupamento de demanda oculta para Compras e termômetro de desgaste por setor. |
| **4. Melhorias Contínuas** | Sugestões práticas enviadas pela equipe com apoio/votos e retorno da liderança. | Trilha auditável (`Em análise`, `Em teste`, `Implementada`, `Recusada`) com 1 voto por colaborador. |

### 3 Diferenciais Técnicos

1. **Agrupamento Multi-Setor:** Evita chamados duplicados consolidando reportes equivalentes em um card pai (`chamados_agrupados`) com contagem detalhada por setor (`ocorrencias_setor`).
2. **Status & Escalonamento SLA:** Fluxo transparente (`REPORTADO` → `EM_ACAO` → `RESOLVIDO`) com motor agendado (`@Scheduled` a cada 60s) e escalonamento automático (`N1_SUPERVISOR` → `N2_GERENCIA` → `N3_DIRETORIA`) por prazo ou ao atingir `>= 2` setores.
3. **Termômetro Perda vs. Ganho:** Cruza o tempo em aberto do chamado com métricas do PDV do setor (`metricas_pdv_setor`) para comparar `Perda Estimada (R$)` vs. `Custo do Insumo (R$)`:
   ```text
   Perda (R$) = Venda Média/Hora × Horas em Aberto × Fator de Impacto (%)
   ```

---

## Arquitetura e Stack Tecnológica

```text
giro-operacional-web/ (HTML Partials + Tailwind + JS ES Modules)
        │
        │ HTTPS / JSON (Authorization: Bearer <token>)
        ▼
giro-operacional-api/ (Java 21 + Spring Boot 3.x + Spring Security + JPA)
        │
        ├── Banco Relacional SQL (PostgreSQL / MySQL + Flyway V1..V3)
        └── Integração PDV / ERP (Venda média/hora, custo insumos, colaboradores)
```

### Estrutura do Repositório

```text
Maratona-Vieira/
├── README.md
├── giro-operacional-api/          # Backend REST (Java 21 / Spring Boot 3.x)
│   ├── pom.xml
│   ├── README.md
│   └── src/
│       ├── main/java/br/com/giro/operacional/
│       │   ├── config/            # CORS, Scheduling (@EnableScheduling) e OpenAPI/Swagger
│       │   ├── security/          # Autenticação stateless Bearer e matriz de permissões
│       │   ├── domain/            # Entidades JPA e enums de domínio
│       │   ├── repository/        # Repositórios Spring Data JPA
│       │   ├── dto/               # Contratos de request e response JSON
│       │   ├── service/           # Regras de negócio, SLA job e cálculo financeiro
│       │   ├── controller/        # Endpoints REST (/api/...)
│       │   └── exception/         # Exceções de domínio e GlobalExceptionHandler
│       ├── main/resources/
│       │   ├── application.yml
│       │   └── db/migration/      # Migrations Flyway (V1, V2 e V3)
│       └── test/java/br/com/giro/operacional/service/
│
└── giro-operacional-web/          # Frontend Modular (HTML + Tailwind + ES Modules)
    ├── index.html                 # Seleção simulada de perfil (Colaborador vs. Gerência)
    ├── colaborador.html           # Central do Colaborador (4 módulos)
    ├── gerencia.html              # Painel Gerencial (Perda vs. Ganho e escalonamentos)
    ├── partials/                  # Fragmentos HTML reutilizáveis e módulos isolados
    └── assets/
        ├── css/                   # Camadas CSS: tokens.css, components.css e main.css
        └── js/
            ├── config/            # tailwind.config.js e env.js (API_BASE_URL e tokens)
            ├── services/          # apiClient.js (fetch + Bearer) e serviços por recurso
            ├── components/        # Renderizadores dinâmicos de cards e toast
            ├── pages/             # Controladores das páginas (colaboradorPage / gerenciaPage)
            └── utils/             # loader.js (injeção de partials) e formatters.js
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

---

## Banco de Dados (Migrations Flyway)

As migrations em `giro-operacional-api/src/main/resources/db/migration/` contemplam:
* **`V1__create_tabelas_core.sql`**: `setores`, `usuarios_integrados`, `chamados_agrupados`, `ocorrencias_setor`.
* **`V2__create_sla_financeiro_votos.sql`**: `historico_status`, `metricas_pdv_setor`, `melhorias_votos`.
* **`V3__seed_dados_iniciais_mvp.sql`**: carga inicial de setores (Padaria, Frios, Caixas, Hortifruti, Entrada), tokens de teste e métricas do PDV.

---

## Execução Local (Prevista após implementação)

1. **Banco de Dados e Backend:**
   * Crie o banco `giro_operacional` no PostgreSQL ou MySQL e configure `spring.datasource` em [application.yml](giro-operacional-api/src/main/resources/application.yml).
   * Execute o backend a partir de `giro-operacional-api/`:
     ```bash
     ./mvnw spring-boot:run
     ```
   * O Flyway aplicará automaticamente `V1`, `V2` e `V3`. A documentação interativa estará disponível em `/swagger-ui.html`.

2. **Frontend:**
   * Sirva a pasta `giro-operacional-web/` via Live Server (`http://127.0.0.1:5500` ou `http://localhost:5500`, liberados em `CorsConfig.java`) ou copie os arquivos estáticos para `giro-operacional-api/src/main/resources/static/` para servir na porta `8080`.
