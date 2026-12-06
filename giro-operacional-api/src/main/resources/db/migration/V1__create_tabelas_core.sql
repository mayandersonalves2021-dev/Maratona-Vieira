-- Estrutura inicial das tabelas principais do sistema

CREATE TABLE setores (
    id         BIGSERIAL PRIMARY KEY,
    nome       VARCHAR(80) NOT NULL,
    codigo_pdv VARCHAR(30) NOT NULL,

    CONSTRAINT uk_setores_nome UNIQUE (nome),
    CONSTRAINT uk_setores_codigo_pdv UNIQUE (codigo_pdv)
);

CREATE TABLE usuarios_integrados (
    id            BIGSERIAL PRIMARY KEY,
    matricula_erp VARCHAR(40)  NOT NULL,
    nome          VARCHAR(120) NOT NULL,
    perfil        VARCHAR(30)  NOT NULL,
    setor_id      BIGINT       NOT NULL,
    token_acesso  VARCHAR(120) NOT NULL,

    CONSTRAINT uk_usuarios_matricula_erp UNIQUE (matricula_erp),
    CONSTRAINT uk_usuarios_token_acesso UNIQUE (token_acesso),
    CONSTRAINT fk_usuarios_setor FOREIGN KEY (setor_id) REFERENCES setores (id),
    CONSTRAINT ck_usuarios_perfil CHECK (perfil IN ('COLABORADOR', 'SUPERVISOR', 'GERENTE', 'DIRETOR'))
);

CREATE TABLE chamados_agrupados (
    id                BIGSERIAL PRIMARY KEY,
    modulo            VARCHAR(40)  NOT NULL,
    item_chave        VARCHAR(100) NOT NULL,
    titulo            VARCHAR(160) NOT NULL,
    status            VARCHAR(25)  NOT NULL DEFAULT 'REPORTADO',
    nivel_atual       INT          NOT NULL DEFAULT 1,
    total_ocorrencias INT          NOT NULL DEFAULT 1,
    criado_em         TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sla_limite_em     TIMESTAMP    NOT NULL,

    CONSTRAINT ck_chamados_modulo CHECK (
        modulo IN ('LOGISTICA_INSUMOS', 'SUPORTE_OPERACIONAL', 'FEEDBACK_DEMANDA', 'MELHORIAS_CONTINUAS')
    ),
    CONSTRAINT ck_chamados_status CHECK (status IN ('REPORTADO', 'EM_ACAO', 'RESOLVIDO')),
    CONSTRAINT ck_chamados_nivel_atual CHECK (nivel_atual BETWEEN 1 AND 3),
    CONSTRAINT ck_chamados_total_ocorrencias CHECK (total_ocorrencias >= 1)
);

CREATE TABLE ocorrencias_setor (
    id         BIGSERIAL PRIMARY KEY,
    chamado_id BIGINT    NOT NULL,
    setor_id   BIGINT    NOT NULL,
    usuario_id BIGINT    NOT NULL,
    observacao TEXT,
    criado_em  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_ocorrencias_chamado FOREIGN KEY (chamado_id) REFERENCES chamados_agrupados (id),
    CONSTRAINT fk_ocorrencias_setor FOREIGN KEY (setor_id) REFERENCES setores (id),
    CONSTRAINT fk_ocorrencias_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios_integrados (id)
);

-- Índices para consultas de deduplicação, filtros e contagem por setor
CREATE INDEX idx_usuarios_setor_id ON usuarios_integrados (setor_id);
CREATE INDEX idx_chamados_deduplicacao ON chamados_agrupados (modulo, item_chave, status);
CREATE INDEX idx_chamados_status_nivel ON chamados_agrupados (status, nivel_atual);
CREATE INDEX idx_ocorrencias_chamado_setor ON ocorrencias_setor (chamado_id, setor_id);
CREATE INDEX idx_ocorrencias_usuario_id ON ocorrencias_setor (usuario_id);
