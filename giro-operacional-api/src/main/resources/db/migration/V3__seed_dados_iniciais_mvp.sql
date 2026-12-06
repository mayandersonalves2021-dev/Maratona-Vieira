-- Carga inicial de setores, usuários de teste e métricas simuladas do PDV

INSERT INTO setores (nome, codigo_pdv) VALUES
    ('Padaria',    'PDV-PAD-01'),
    ('Frios',      'PDV-FRI-02'),
    ('Açougue',    'PDV-ACO-03'),
    ('Caixas',     'PDV-CXA-04'),
    ('Hortifruti', 'PDV-HRT-05'),
    ('Mercearia',  'PDV-MER-06'),
    ('Entrada',    'PDV-ENT-07')
ON CONFLICT (nome) DO NOTHING;

INSERT INTO usuarios_integrados (matricula_erp, nome, perfil, setor_id, token_acesso)
SELECT u.matricula_erp, u.nome, u.perfil, s.id, u.token_acesso
FROM (VALUES
    ('ERP-1001', 'Ana Paula (Padaria)',     'COLABORADOR', 'Padaria',   'token-colab-padaria'),
    ('ERP-1002', 'Carlos Silva (Frios)',    'COLABORADOR', 'Frios',     'token-colab-frios'),
    ('ERP-1003', 'Mariana Costa (Caixas)',  'COLABORADOR', 'Caixas',    'token-colab-caixas'),
    ('ERP-2001', 'Roberto Lima (Sup.)',     'SUPERVISOR',  'Entrada',   'token-supervisor-loja'),
    ('ERP-3001', 'Fernanda Souza (Ger.)',   'GERENTE',     'Entrada',   'token-gerente-loja'),
    ('ERP-4001', 'Eduardo Martins (Dir.)',  'DIRETOR',     'Entrada',   'token-diretor-rede')
) AS u(matricula_erp, nome, perfil, setor_nome, token_acesso)
JOIN setores s ON s.nome = u.setor_nome
ON CONFLICT (matricula_erp) DO NOTHING;

INSERT INTO metricas_pdv_setor (setor_id, faixa_hora, venda_media_hora, fator_impacto, custo_insumo_ref)
SELECT s.id, m.faixa_hora, m.venda_media_hora, m.fator_impacto, m.custo_insumo_ref
FROM (VALUES
    ('Padaria',    'GERAL', 1850.00, 0.3500, 120.00),
    ('Frios',      'GERAL', 2100.00, 0.3000, 110.00),
    ('Açougue',    'GERAL', 2600.00, 0.3500, 140.00),
    ('Caixas',     'GERAL', 4500.00, 0.4000,  80.00),
    ('Hortifruti', 'GERAL', 1650.00, 0.2500,  95.00),
    ('Mercearia',  'GERAL', 2300.00, 0.2000,  75.00),
    ('Entrada',    'GERAL', 1200.00, 0.1500,  50.00)
) AS m(setor_nome, faixa_hora, venda_media_hora, fator_impacto, custo_insumo_ref)
JOIN setores s ON s.nome = m.setor_nome
ON CONFLICT (setor_id, faixa_hora) DO NOTHING;
