package br.com.giro.operacional.config;

import br.com.giro.operacional.domain.MetricaPdvSetor;
import br.com.giro.operacional.domain.Setor;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.PerfilAcesso;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.MetricaPdvSetorRepository;
import br.com.giro.operacional.repository.SetorRepository;
import br.com.giro.operacional.repository.UsuarioIntegradoRepository;
import java.math.BigDecimal;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Popula o banco H2 embutido no perfil {@code demo} com exatamente os mesmos setores,
 * usuários, métricas PDV e 7 chamados iniciais das migrations PostgreSQL V3 e V4.
 */
@Slf4j
@Component
@Profile("demo")
@RequiredArgsConstructor
public class DemoDataSeeder implements ApplicationRunner {

    private final SetorRepository setorRepository;
    private final UsuarioIntegradoRepository usuarioRepository;
    private final MetricaPdvSetorRepository metricaRepository;
    private final ChamadoAgrupadoRepository chamadoRepository;
    private final JdbcTemplate jdbcTemplate;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (setorRepository.count() > 0 || chamadoRepository.count() > 0) {
            return;
        }

        Map<String, Setor> setores = seedSetores();
        Map<String, UsuarioIntegrado> usuarios = seedUsuarios(setores);
        seedMetricasPdv(setores);
        seedChamadosDemonstracao(setores, usuarios);

        log.info("Perfil demo inicializado com {} setores, {} usuarios e 7 chamados de demonstracao.",
                setores.size(), usuarios.size());
    }

    private Map<String, Setor> seedSetores() {
        Map<String, Setor> map = new LinkedHashMap<>();
        map.put("Padaria", setorRepository.save(new Setor("Padaria", "PDV-PAD-01")));
        map.put("Frios", setorRepository.save(new Setor("Frios", "PDV-FRI-02")));
        map.put("Açougue", setorRepository.save(new Setor("Açougue", "PDV-ACO-03")));
        map.put("Caixas", setorRepository.save(new Setor("Caixas", "PDV-CXA-04")));
        map.put("Hortifruti", setorRepository.save(new Setor("Hortifruti", "PDV-HRT-05")));
        map.put("Mercearia", setorRepository.save(new Setor("Mercearia", "PDV-MER-06")));
        map.put("Entrada", setorRepository.save(new Setor("Entrada", "PDV-ENT-07")));
        return map;
    }

    private Map<String, UsuarioIntegrado> seedUsuarios(Map<String, Setor> setores) {
        Map<String, UsuarioIntegrado> map = new LinkedHashMap<>();
        map.put("ERP-1001", usuarioRepository.save(new UsuarioIntegrado(
                "ERP-1001", "Ana Paula (Padaria)", PerfilAcesso.COLABORADOR, setores.get("Padaria"), "token-colab-padaria")));
        map.put("ERP-1002", usuarioRepository.save(new UsuarioIntegrado(
                "ERP-1002", "Carlos Silva (Frios)", PerfilAcesso.COLABORADOR, setores.get("Frios"), "token-colab-frios")));
        map.put("ERP-1003", usuarioRepository.save(new UsuarioIntegrado(
                "ERP-1003", "Mariana Costa (Caixas)", PerfilAcesso.COLABORADOR, setores.get("Caixas"), "token-colab-caixas")));
        map.put("ERP-2001", usuarioRepository.save(new UsuarioIntegrado(
                "ERP-2001", "Roberto Lima (Sup.)", PerfilAcesso.SUPERVISOR, setores.get("Entrada"), "token-supervisor-loja")));
        map.put("ERP-3001", usuarioRepository.save(new UsuarioIntegrado(
                "ERP-3001", "Fernanda Souza (Ger.)", PerfilAcesso.GERENTE, setores.get("Entrada"), "token-gerente-loja")));
        map.put("ERP-4001", usuarioRepository.save(new UsuarioIntegrado(
                "ERP-4001", "Eduardo Martins (Dir.)", PerfilAcesso.DIRETOR, setores.get("Entrada"), "token-diretor-rede")));
        return map;
    }

    private void seedMetricasPdv(Map<String, Setor> setores) {
        metricaRepository.save(new MetricaPdvSetor(setores.get("Padaria"), "GERAL", bd("1850.00"), bd("0.3500"), bd("120.00")));
        metricaRepository.save(new MetricaPdvSetor(setores.get("Frios"), "GERAL", bd("2100.00"), bd("0.3000"), bd("110.00")));
        metricaRepository.save(new MetricaPdvSetor(setores.get("Açougue"), "GERAL", bd("2600.00"), bd("0.3500"), bd("140.00")));
        metricaRepository.save(new MetricaPdvSetor(setores.get("Caixas"), "GERAL", bd("4500.00"), bd("0.4000"), bd("80.00")));
        metricaRepository.save(new MetricaPdvSetor(setores.get("Hortifruti"), "GERAL", bd("1650.00"), bd("0.2500"), bd("95.00")));
        metricaRepository.save(new MetricaPdvSetor(setores.get("Mercearia"), "GERAL", bd("2300.00"), bd("0.2000"), bd("75.00")));
        metricaRepository.save(new MetricaPdvSetor(setores.get("Entrada"), "GERAL", bd("1200.00"), bd("0.1500"), bd("50.00")));
    }

    private void seedChamadosDemonstracao(Map<String, Setor> setores, Map<String, UsuarioIntegrado> usuarios) {
        LocalDateTime agora = LocalDateTime.now();

        Long sPadaria = setores.get("Padaria").getId();
        Long sFrios = setores.get("Frios").getId();
        Long sAcougue = setores.get("Açougue").getId();
        Long sCaixas = setores.get("Caixas").getId();
        Long sHortifruti = setores.get("Hortifruti").getId();
        Long sEntrada = setores.get("Entrada").getId();

        Long uPadaria = usuarios.get("ERP-1001").getId();
        Long uFrios = usuarios.get("ERP-1002").getId();
        Long uCaixas = usuarios.get("ERP-1003").getId();
        Long uSupervisor = usuarios.get("ERP-2001").getId();
        Long uGerente = usuarios.get("ERP-3001").getId();

        // 1. LOGISTICA_INSUMOS (Aberto, EM_ACAO, N2 multi-setor: Padaria + Frios)
        Long c1 = insertChamado("LOGISTICA_INSUMOS", "falta_tigela_descartavel_250ml",
                "Falta de tigela descartável 250ml", "EM_ACAO", 2, 3,
                agora.minusHours(2), agora.plusMinutes(18));
        insertOcorrencia(c1, sPadaria, uPadaria, "Sem tigelas 250ml para porções de salgados na vitrine.", agora.minusHours(2));
        insertOcorrencia(c1, sFrios, uFrios, "Estoque zerado na ilha de frios; clientes aguardando embalagem.", agora.minusMinutes(95));
        insertOcorrencia(c1, sPadaria, uPadaria, "Segundo turno confirmou ruptura total no balcão.", agora.minusMinutes(55));
        insertHistorico(c1, null, "REPORTADO", 1, null, agora.minusHours(2));
        insertHistorico(c1, "REPORTADO", "REPORTADO", 2, null, agora.minusMinutes(95));
        insertHistorico(c1, "REPORTADO", "EM_ACAO", 2, uGerente, agora.minusMinutes(45));

        // 2. SUPORTE_OPERACIONAL (Aberto, EM_ACAO, N2 multi-setor: Caixas + Entrada)
        Long c2 = insertChamado("SUPORTE_OPERACIONAL", "fila_longa_caixas_rapidos",
                "Fila longa nos caixas rápidos", "EM_ACAO", 2, 2,
                agora.minusMinutes(90), agora.plusMinutes(12));
        insertOcorrencia(c2, sCaixas, uCaixas, "Movimento intenso após 17h30; necessário abrir caixas 04 e 05.", agora.minusMinutes(90));
        insertOcorrencia(c2, sEntrada, uSupervisor, "Fila chegando ao corredor principal; prioridade de frente de loja.", agora.minusMinutes(70));
        insertHistorico(c2, null, "REPORTADO", 1, null, agora.minusMinutes(90));
        insertHistorico(c2, "REPORTADO", "REPORTADO", 2, null, agora.minusMinutes(70));
        insertHistorico(c2, "REPORTADO", "EM_ACAO", 2, uSupervisor, agora.minusMinutes(40));

        // 3. LOGISTICA_INSUMOS (Aberto, REPORTADO, N1: Hortifruti)
        Long c3 = insertChamado("LOGISTICA_INSUMOS", "falta_papel_filme_pvc",
                "Falta de papel filme PVC", "REPORTADO", 1, 1,
                agora.minusHours(1), agora.plusHours(2));
        insertOcorrencia(c3, sHortifruti, uPadaria, "Rolo reserva no fim da banca de folhas.", agora.minusHours(1));
        insertHistorico(c3, null, "REPORTADO", 1, null, agora.minusHours(1));

        // 4. FEEDBACK_DEMANDA (Aberto, REPORTADO, N1: Frios)
        Long c4 = insertChamado("FEEDBACK_DEMANDA", "embalagem_fracionada_queijo_minas",
                "Cliente pediu queijo minas em porção menor (200g)", "REPORTADO", 1, 2,
                agora.minusHours(3), agora.plusHours(3));
        insertOcorrencia(c4, sFrios, uFrios, "Três clientes desistiram da bandeja de 500g no turno da tarde.", agora.minusHours(3));
        insertOcorrencia(c4, sFrios, uFrios, "Nova solicitação no atendimento de balcão por porção fracionada.", agora.minusMinutes(80));
        insertHistorico(c4, null, "REPORTADO", 1, null, agora.minusHours(3));

        // 5. MELHORIAS_CONTINUAS (Aberto, REPORTADO, N1: Padaria + Frios + Caixas com votos)
        Long c5 = insertChamado("MELHORIAS_CONTINUAS", "kit_reposicao_rapida_embalagens",
                "Kit fixo de reposição rápida de embalagens por turno", "REPORTADO", 1, 3,
                agora.minusHours(4), agora.plusHours(6));
        insertOcorrencia(c5, sPadaria, uPadaria, "Reduz deslocamento até o estoque central nos horários de pico.", agora.minusHours(4));
        insertOcorrencia(c5, sFrios, uFrios, "Apoio na padronização das caixas organizadoras por turno.", agora.minusMinutes(190));
        insertOcorrencia(c5, sCaixas, uCaixas, "Também agiliza a reposição de bobinas e sacolas na frente de loja.", agora.minusMinutes(135));
        insertVoto(c5, uPadaria, agora.minusHours(4));
        insertVoto(c5, uFrios, agora.minusMinutes(190));
        insertVoto(c5, uCaixas, agora.minusMinutes(135));
        insertHistorico(c5, null, "REPORTADO", 1, null, agora.minusHours(4));

        // 6. LOGISTICA_INSUMOS (RESOLVIDO, N2 multi-setor: Padaria + Açougue — 2.50h congeladas)
        Long c6 = insertChamado("LOGISTICA_INSUMOS", "reposicao_sacola_kraft_bandejas",
                "Reposição de sacolas kraft e bandejas de corte", "RESOLVIDO", 2, 2,
                agora.minusHours(6), agora.minusMinutes(330));
        insertOcorrencia(c6, sPadaria, uPadaria, "Sacolas kraft no último fardo no balcão de pães.", agora.minusHours(6));
        insertOcorrencia(c6, sAcougue, uFrios, "Bandejas médias perto do fim no atendimento do açougue.", agora.minusMinutes(340));
        insertHistorico(c6, null, "REPORTADO", 1, null, agora.minusHours(6));
        insertHistorico(c6, "REPORTADO", "EM_ACAO", 2, uSupervisor, agora.minusMinutes(320));
        insertHistorico(c6, "EM_ACAO", "RESOLVIDO", 2, uGerente, agora.minusMinutes(210));

        // 7. SUPORTE_OPERACIONAL (RESOLVIDO, N2 multi-setor: Açougue + Caixas — 2.00h congeladas)
        Long c7 = insertChamado("SUPORTE_OPERACIONAL", "instabilidade_balanca_etiquetadora_acougue",
                "Instabilidade na balança etiquetadora do Açougue", "RESOLVIDO", 2, 2,
                agora.minusHours(8), agora.minusMinutes(465));
        insertOcorrencia(c7, sAcougue, uFrios, "Etiqueta saindo com código ilegível na balança 02.", agora.minusHours(8));
        insertOcorrencia(c7, sCaixas, uCaixas, "Caixas precisando digitar código manual dos cortes embalados.", agora.minusMinutes(460));
        insertHistorico(c7, null, "REPORTADO", 1, null, agora.minusHours(8));
        insertHistorico(c7, "REPORTADO", "EM_ACAO", 2, uSupervisor, agora.minusMinutes(450));
        insertHistorico(c7, "EM_ACAO", "RESOLVIDO", 2, uGerente, agora.minusHours(6));
    }

    private Long insertChamado(
            String modulo,
            String itemChave,
            String titulo,
            String status,
            int nivelAtual,
            int totalOcorrencias,
            LocalDateTime criadoEm,
            LocalDateTime slaLimiteEm) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                    """
                    INSERT INTO chamados_agrupados
                    (modulo, item_chave, titulo, status, nivel_atual, total_ocorrencias, criado_em, sla_limite_em)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, modulo);
            ps.setString(2, itemChave);
            ps.setString(3, titulo);
            ps.setString(4, status);
            ps.setInt(5, nivelAtual);
            ps.setInt(6, totalOcorrencias);
            ps.setTimestamp(7, Timestamp.valueOf(criadoEm));
            ps.setTimestamp(8, Timestamp.valueOf(slaLimiteEm));
            return ps;
        }, keyHolder);
        Number key = keyHolder.getKey();
        return key != null ? key.longValue() : null;
    }

    private void insertOcorrencia(Long chamadoId, Long setorId, Long usuarioId, String observacao, LocalDateTime criadoEm) {
        jdbcTemplate.update(
                "INSERT INTO ocorrencias_setor (chamado_id, setor_id, usuario_id, observacao, criado_em) VALUES (?, ?, ?, ?, ?)",
                chamadoId, setorId, usuarioId, observacao, Timestamp.valueOf(criadoEm));
    }

    private void insertHistorico(
            Long chamadoId,
            String statusAnterior,
            String statusNovo,
            int nivelDestino,
            Long responsavelId,
            LocalDateTime dataHora) {
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                    """
                    INSERT INTO historico_status
                    (chamado_id, status_anterior, status_novo, nivel_destino, responsavel_id, data_hora)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """);
            ps.setLong(1, chamadoId);
            if (statusAnterior == null) {
                ps.setNull(2, Types.VARCHAR);
            } else {
                ps.setString(2, statusAnterior);
            }
            ps.setString(3, statusNovo);
            ps.setInt(4, nivelDestino);
            if (responsavelId == null) {
                ps.setNull(5, Types.BIGINT);
            } else {
                ps.setLong(5, responsavelId);
            }
            ps.setTimestamp(6, Timestamp.valueOf(dataHora));
            return ps;
        });
    }

    private void insertVoto(Long chamadoId, Long usuarioId, LocalDateTime criadoEm) {
        jdbcTemplate.update(
                "INSERT INTO melhorias_votos (chamado_id, usuario_id, criado_em) VALUES (?, ?, ?)",
                chamadoId, usuarioId, Timestamp.valueOf(criadoEm));
    }

    private static BigDecimal bd(String value) {
        return new BigDecimal(value);
    }
}
