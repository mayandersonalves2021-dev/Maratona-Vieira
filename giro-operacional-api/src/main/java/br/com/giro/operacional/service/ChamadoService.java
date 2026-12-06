package br.com.giro.operacional.service;

import br.com.giro.operacional.domain.ChamadoAgrupado;
import br.com.giro.operacional.domain.HistoricoStatus;
import br.com.giro.operacional.domain.OcorrenciaSetor;
import br.com.giro.operacional.domain.UsuarioIntegrado;
import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import br.com.giro.operacional.dto.request.AtualizarStatusRequest;
import br.com.giro.operacional.dto.response.ChamadoAgrupadoResponse;
import br.com.giro.operacional.dto.response.SetorContagemResponse;
import br.com.giro.operacional.exception.RecursoNaoEncontradoException;
import br.com.giro.operacional.exception.RegraNegocioException;
import br.com.giro.operacional.repository.ChamadoAgrupadoRepository;
import br.com.giro.operacional.repository.HistoricoStatusRepository;
import br.com.giro.operacional.repository.MelhoriaVotoRepository;
import br.com.giro.operacional.repository.OcorrenciaSetorRepository;
import br.com.giro.operacional.repository.UsuarioIntegradoRepository;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ChamadoService {

    private final ChamadoAgrupadoRepository chamadoRepository;
    private final OcorrenciaSetorRepository ocorrenciaRepository;
    private final HistoricoStatusRepository historicoStatusRepository;
    private final MelhoriaVotoRepository melhoriaVotoRepository;
    private final UsuarioIntegradoRepository usuarioRepository;

    @Transactional(readOnly = true)
    public List<ChamadoAgrupadoResponse> listar(
            ModuloOperacional modulo,
            StatusChamado status,
            Integer nivelAtual,
            Long setorId,
            String setorNome,
            Long usuarioId) {
        String setorNormalizado = (setorNome == null || setorNome.isBlank())
                ? null
                : setorNome.trim().toLowerCase(Locale.ROOT);
        return chamadoRepository.buscarComFiltros(modulo, status, nivelAtual, setorId, setorNormalizado)
                .stream()
                .map(chamado -> toResponse(chamado, usuarioId))
                .toList();
    }

    @Transactional
    public ChamadoAgrupadoResponse atualizarStatus(Long chamadoId, AtualizarStatusRequest request, Long usuarioId) {
        ChamadoAgrupado chamado = buscarPorId(chamadoId);
        if (chamado.getStatus() == StatusChamado.RESOLVIDO) {
            throw new RegraNegocioException("Chamado já foi resolvido.");
        }

        UsuarioIntegrado responsavel = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Usuário responsável não encontrado."));

        StatusChamado anterior = chamado.getStatus();
        chamado.atualizarStatus(request.status());
        chamadoRepository.save(chamado);

        historicoStatusRepository.save(new HistoricoStatus(
                chamado,
                anterior,
                request.status(),
                chamado.getNivelAtual(),
                responsavel
        ));

        return toResponse(chamado, usuarioId);
    }

    @Transactional(readOnly = true)
    public ChamadoAgrupado buscarPorId(Long chamadoId) {
        return chamadoRepository.findById(chamadoId)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Chamado não encontrado: " + chamadoId));
    }

    public ChamadoAgrupadoResponse toResponse(ChamadoAgrupado chamado, Long usuarioId) {
        List<OcorrenciaSetor> ocorrencias = ocorrenciaRepository.findByChamadoIdOrderByCriadoEmAsc(chamado.getId());

        Map<String, Long> contagem = new LinkedHashMap<>();
        for (OcorrenciaSetor ocorrencia : ocorrencias) {
            String nomeSetor = ocorrencia.getSetor().getNome();
            contagem.merge(nomeSetor, 1L, Long::sum);
        }

        List<SetorContagemResponse> setores = contagem.entrySet().stream()
                .map(e -> new SetorContagemResponse(e.getKey(), e.getValue()))
                .toList();

        List<String> observacoes = ocorrencias.stream()
                .map(OcorrenciaSetor::getObservacao)
                .filter(obs -> obs != null && !obs.isBlank())
                .toList();

        long slaRestanteMinutos = Duration.between(LocalDateTime.now(), chamado.getSlaLimiteEm()).toMinutes();
        boolean usuarioApoiou = usuarioId != null
                && melhoriaVotoRepository.existsByChamadoIdAndUsuarioId(chamado.getId(), usuarioId);

        return new ChamadoAgrupadoResponse(
                chamado.getId(),
                chamado.getModulo(),
                chamado.getItemChave(),
                chamado.getTitulo(),
                chamado.getStatus(),
                chamado.getNivelAtual(),
                chamado.getNivelAtual() >= 2,
                chamado.getTotalOcorrencias(),
                slaRestanteMinutos,
                setores,
                observacoes,
                chamado.getCriadoEm(),
                chamado.getSlaLimiteEm(),
                usuarioApoiou
        );
    }
}
