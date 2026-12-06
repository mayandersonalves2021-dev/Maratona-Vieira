-- Carga inicial idempotente de chamados de demonstração do MVP (todos os 4 módulos)
-- Garante que o Painel da Gerência e a Tela do Colaborador exibam dados realistas ao subir um banco limpo.

DO $$
DECLARE
    v_setor_padaria     BIGINT;
    v_setor_frios       BIGINT;
    v_setor_acougue     BIGINT;
    v_setor_caixas      BIGINT;
    v_setor_hortifruti  BIGINT;
    v_setor_entrada     BIGINT;

    v_user_padaria      BIGINT;
    v_user_frios        BIGINT;
    v_user_caixas       BIGINT;
    v_user_supervisor   BIGINT;
    v_user_gerente      BIGINT;

    v_chamado_1         BIGINT;
    v_chamado_2         BIGINT;
    v_chamado_3         BIGINT;
    v_chamado_4         BIGINT;
    v_chamado_5         BIGINT;
    v_chamado_6         BIGINT;
    v_chamado_7         BIGINT;
BEGIN
    IF EXISTS (SELECT 1 FROM chamados_agrupados) THEN
        RETURN;
    END IF;

    SELECT id INTO v_setor_padaria    FROM setores WHERE nome = 'Padaria';
    SELECT id INTO v_setor_frios      FROM setores WHERE nome = 'Frios';
    SELECT id INTO v_setor_acougue    FROM setores WHERE nome = 'Açougue';
    SELECT id INTO v_setor_caixas     FROM setores WHERE nome = 'Caixas';
    SELECT id INTO v_setor_hortifruti FROM setores WHERE nome = 'Hortifruti';
    SELECT id INTO v_setor_entrada    FROM setores WHERE nome = 'Entrada';

    SELECT id INTO v_user_padaria     FROM usuarios_integrados WHERE matricula_erp = 'ERP-1001';
    SELECT id INTO v_user_frios       FROM usuarios_integrados WHERE matricula_erp = 'ERP-1002';
    SELECT id INTO v_user_caixas      FROM usuarios_integrados WHERE matricula_erp = 'ERP-1003';
    SELECT id INTO v_user_supervisor  FROM usuarios_integrados WHERE matricula_erp = 'ERP-2001';
    SELECT id INTO v_user_gerente     FROM usuarios_integrados WHERE matricula_erp = 'ERP-3001';

    -- 1. LOGISTICA_INSUMOS (Aberto, EM_ACAO, Escalonado N2 multi-setor: Padaria + Frios)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'LOGISTICA_INSUMOS',
        'falta_tigela_descartavel_250ml',
        'Falta de tigela descartável 250ml',
        'EM_ACAO',
        2,
        3,
        CURRENT_TIMESTAMP - INTERVAL '2 hours',
        CURRENT_TIMESTAMP + INTERVAL '18 minutes'
    )
    RETURNING id INTO v_chamado_1;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_1, v_setor_padaria, v_user_padaria, 'Sem tigelas 250ml para porções de salgados na vitrine.', CURRENT_TIMESTAMP - INTERVAL '2 hours'),
        (v_chamado_1, v_setor_frios,   v_user_frios,   'Estoque zerado na ilha de frios; clientes aguardando embalagem.', CURRENT_TIMESTAMP - INTERVAL '1 hour 35 minutes'),
        (v_chamado_1, v_setor_padaria, v_user_padaria, 'Segundo turno confirmou ruptura total no balcão.', CURRENT_TIMESTAMP - INTERVAL '55 minutes');

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_1, NULL,        'REPORTADO', 1, NULL,           CURRENT_TIMESTAMP - INTERVAL '2 hours'),
        (v_chamado_1, 'REPORTADO', 'REPORTADO', 2, NULL,           CURRENT_TIMESTAMP - INTERVAL '1 hour 35 minutes'),
        (v_chamado_1, 'REPORTADO', 'EM_ACAO',   2, v_user_gerente, CURRENT_TIMESTAMP - INTERVAL '45 minutes');

    -- 2. SUPORTE_OPERACIONAL (Aberto, EM_ACAO, Escalonado N2 multi-setor: Caixas + Entrada)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'SUPORTE_OPERACIONAL',
        'fila_longa_caixas_rapidos',
        'Fila longa nos caixas rápidos',
        'EM_ACAO',
        2,
        2,
        CURRENT_TIMESTAMP - INTERVAL '1 hour 30 minutes',
        CURRENT_TIMESTAMP + INTERVAL '12 minutes'
    )
    RETURNING id INTO v_chamado_2;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_2, v_setor_caixas,  v_user_caixas,     'Movimento intenso após 17h30; necessário abrir caixas 04 e 05.', CURRENT_TIMESTAMP - INTERVAL '1 hour 30 minutes'),
        (v_chamado_2, v_setor_entrada, v_user_supervisor, 'Fila chegando ao corredor principal; prioridade de frente de loja.', CURRENT_TIMESTAMP - INTERVAL '1 hour 10 minutes');

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_2, NULL,        'REPORTADO', 1, NULL,              CURRENT_TIMESTAMP - INTERVAL '1 hour 30 minutes'),
        (v_chamado_2, 'REPORTADO', 'REPORTADO', 2, NULL,              CURRENT_TIMESTAMP - INTERVAL '1 hour 10 minutes'),
        (v_chamado_2, 'REPORTADO', 'EM_ACAO',   2, v_user_supervisor, CURRENT_TIMESTAMP - INTERVAL '40 minutes');

    -- 3. LOGISTICA_INSUMOS (Aberto, REPORTADO, N1: Hortifruti)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'LOGISTICA_INSUMOS',
        'falta_papel_filme_pvc',
        'Falta de papel filme PVC',
        'REPORTADO',
        1,
        1,
        CURRENT_TIMESTAMP - INTERVAL '1 hour',
        CURRENT_TIMESTAMP + INTERVAL '2 hours'
    )
    RETURNING id INTO v_chamado_3;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_3, v_setor_hortifruti, v_user_padaria, 'Rolo reserva no fim da banca de folhas.', CURRENT_TIMESTAMP - INTERVAL '1 hour');

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_3, NULL, 'REPORTADO', 1, NULL, CURRENT_TIMESTAMP - INTERVAL '1 hour');

    -- 4. FEEDBACK_DEMANDA (Aberto, REPORTADO, N1: Frios — qualitativo, sem perda PDV)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'FEEDBACK_DEMANDA',
        'embalagem_fracionada_queijo_minas',
        'Cliente pediu queijo minas em porção menor (200g)',
        'REPORTADO',
        1,
        2,
        CURRENT_TIMESTAMP - INTERVAL '3 hours',
        CURRENT_TIMESTAMP + INTERVAL '3 hours'
    )
    RETURNING id INTO v_chamado_4;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_4, v_setor_frios, v_user_frios, 'Três clientes desistiram da bandeja de 500g no turno da tarde.', CURRENT_TIMESTAMP - INTERVAL '3 hours'),
        (v_chamado_4, v_setor_frios, v_user_frios, 'Nova solicitação no atendimento de balcão por porção fracionada.', CURRENT_TIMESTAMP - INTERVAL '1 hour 20 minutes');

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_4, NULL, 'REPORTADO', 1, NULL, CURRENT_TIMESTAMP - INTERVAL '3 hours');

    -- 5. MELHORIAS_CONTINUAS (Aberto, REPORTADO, N1: Padaria + Frios + Caixas com votos)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'MELHORIAS_CONTINUAS',
        'kit_reposicao_rapida_embalagens',
        'Kit fixo de reposição rápida de embalagens por turno',
        'REPORTADO',
        1,
        3,
        CURRENT_TIMESTAMP - INTERVAL '4 hours',
        CURRENT_TIMESTAMP + INTERVAL '6 hours'
    )
    RETURNING id INTO v_chamado_5;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_5, v_setor_padaria, v_user_padaria, 'Reduz deslocamento até o estoque central nos horários de pico.', CURRENT_TIMESTAMP - INTERVAL '4 hours'),
        (v_chamado_5, v_setor_frios,   v_user_frios,   'Apoio na padronização das caixas organizadoras por turno.', CURRENT_TIMESTAMP - INTERVAL '3 hours 10 minutes'),
        (v_chamado_5, v_setor_caixas,  v_user_caixas,  'Também agiliza a reposição de bobinas e sacolas na frente de loja.', CURRENT_TIMESTAMP - INTERVAL '2 hours 15 minutes');

    INSERT INTO melhorias_votos (chamado_id, usuario_id, criado_em) VALUES
        (v_chamado_5, v_user_padaria, CURRENT_TIMESTAMP - INTERVAL '4 hours'),
        (v_chamado_5, v_user_frios,   CURRENT_TIMESTAMP - INTERVAL '3 hours 10 minutes'),
        (v_chamado_5, v_user_caixas,  CURRENT_TIMESTAMP - INTERVAL '2 hours 15 minutes')
    ON CONFLICT (chamado_id, usuario_id) DO NOTHING;

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_5, NULL, 'REPORTADO', 1, NULL, CURRENT_TIMESTAMP - INTERVAL '4 hours');

    -- 6. LOGISTICA_INSUMOS (RESOLVIDO, N2 multi-setor: Padaria + Açougue — janela congelada de 2.50h)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'LOGISTICA_INSUMOS',
        'reposicao_sacola_kraft_bandejas',
        'Reposição de sacolas kraft e bandejas de corte',
        'RESOLVIDO',
        2,
        2,
        CURRENT_TIMESTAMP - INTERVAL '6 hours',
        CURRENT_TIMESTAMP - INTERVAL '5 hours 30 minutes'
    )
    RETURNING id INTO v_chamado_6;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_6, v_setor_padaria, v_user_padaria, 'Sacolas kraft no último fardo no balcão de pães.', CURRENT_TIMESTAMP - INTERVAL '6 hours'),
        (v_chamado_6, v_setor_acougue, v_user_frios,   'Bandejas médias perto do fim no atendimento do açougue.', CURRENT_TIMESTAMP - INTERVAL '5 hours 40 minutes');

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_6, NULL,        'REPORTADO', 1, NULL,              CURRENT_TIMESTAMP - INTERVAL '6 hours'),
        (v_chamado_6, 'REPORTADO', 'EM_ACAO',   2, v_user_supervisor, CURRENT_TIMESTAMP - INTERVAL '5 hours 20 minutes'),
        (v_chamado_6, 'EM_ACAO',   'RESOLVIDO', 2, v_user_gerente,    CURRENT_TIMESTAMP - INTERVAL '3 hours 30 minutes');

    -- 7. SUPORTE_OPERACIONAL (RESOLVIDO, N2 multi-setor: Açougue + Caixas — janela congelada de 2.00h)
    INSERT INTO chamados_agrupados (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
    VALUES (
        'SUPORTE_OPERACIONAL',
        'instabilidade_balanca_etiquetadora_acougue',
        'Instabilidade na balança etiquetadora do Açougue',
        'RESOLVIDO',
        2,
        2,
        CURRENT_TIMESTAMP - INTERVAL '8 hours',
        CURRENT_TIMESTAMP - INTERVAL '7 hours 45 minutes'
    )
    RETURNING id INTO v_chamado_7;

    INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES
        (v_chamado_7, v_setor_acougue, v_user_frios,  'Etiqueta saindo com código ilegível na balança 02.', CURRENT_TIMESTAMP - INTERVAL '8 hours'),
        (v_chamado_7, v_setor_caixas,  v_user_caixas, 'Caixas precisando digitar código manual dos cortes embalados.', CURRENT_TIMESTAMP - INTERVAL '7 hours 40 minutes');

    INSERT INTO historico_status (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora) VALUES
        (v_chamado_7, NULL,        'REPORTADO', 1, NULL,              CURRENT_TIMESTAMP - INTERVAL '8 hours'),
        (v_chamado_7, 'REPORTADO', 'EM_ACAO',   2, v_user_supervisor, CURRENT_TIMESTAMP - INTERVAL '7 hours 30 minutes'),
        (v_chamado_7, 'EM_ACAO',   'RESOLVIDO', 2, v_user_gerente,    CURRENT_TIMESTAMP - INTERVAL '6 hours');
END $$;
