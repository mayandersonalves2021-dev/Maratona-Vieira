-- Tabelas de auditoria de SLA, métricas financeiras do PDV e votos em melhorias

CREATE TABLE historico_status (
    id              BIGSERIAL PRIMARY KEY,
    chamado_id      BIGINT      NOT NULL,
    status_anterior VARCHAR(25),
    status_novo     VARCHAR(25) NOT NULL,
    nivel_destino   INT         NOT NULL,
    responsavel_id  BIGINT,
    data_hora       TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_historico_chamado FOREIGN KEY (chamado_id) REFERENCES chamados_agrupados (id),
    CONSTRAINT fk_historico_responsavel FOREIGN KEY (responsavel_id) REFERENCES usuarios_integrados (id),
    CONSTRAINT ck_historico_status_anterior CHECK (
        status_anterior IS NULL OR status_anterior IN ('REPORTADO', 'EM_ACAO', 'RESOLVIDO')
    ),
    CONSTRAINT ck_historico_status_novo CHECK (status_novo IN ('REPORTADO', 'EM_ACAO', 'RESOLVIDO')),
    CONSTRAINT ck_historico_nivel_destino CHECK (nivel_destino BETWEEN 1 AND 3)
);

CREATE TABLE metricas_pdv_setor (
    id               BIGSERIAL PRIMARY KEY,
    setor_id         BIGINT        NOT NULL,
    faixa_hora       VARCHAR(20)   NOT NULL DEFAULT 'GERAL',
    venda_media_hora NUMERIC(12,2) NOT NULL,
    fator_impacto    NUMERIC(5,4)  NOT NULL,
    custo_insumo_ref NUMERIC(12,2) NOT NULL,

    CONSTRAINT fk_metricas_setor FOREIGN KEY (setor_id) REFERENCES setores (id),
    CONSTRAINT uk_metricas_setor_faixa UNIQUE (setor_id, faixa_hora),
    CONSTRAINT ck_metricas_venda_media CHECK (venda_media_hora >= 0),
    CONSTRAINT ck_metricas_fator_impacto CHECK (fator_impacto >= 0 AND fator_impacto <= 1),
    CONSTRAINT ck_metricas_custo_insumo CHECK (custo_insumo_ref >= 0)
);

CREATE TABLE melhorias_votos (
    id         BIGSERIAL PRIMARY KEY,
    chamado_id BIGINT    NOT NULL,
    usuario_id BIGINT    NOT NULL,
    criado_em  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_votos_chamado FOREIGN KEY (chamado_id) REFERENCES chamados_agrupados (id),
    CONSTRAINT fk_votos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios_integrados (id),
    CONSTRAINT uk_voto_unico_colaborador UNIQUE (chamado_id, usuario_id)
);

-- Índices para trilha de auditoria, cálculo financeiro e contagem de votos
CREATE INDEX idx_historico_chamado_data ON historico_status (chamado_id, data_hora);
CREATE INDEX idx_metricas_setor_id ON metricas_pdv_setor (setor_id);
CREATE INDEX idx_votos_chamado_id ON melhorias_votos (chamado_id);
