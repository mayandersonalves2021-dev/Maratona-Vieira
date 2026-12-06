package br.com.giro.operacional.domain;

import br.com.giro.operacional.domain.enums.StatusChamado;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "historico_status")
public class HistoricoStatus {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chamado_id", nullable = false)
    private ChamadoAgrupado chamado;

    @Enumerated(EnumType.STRING)
    @Column(name = "status_anterior", length = 25)
    private StatusChamado statusAnterior;

    @Enumerated(EnumType.STRING)
    @Column(name = "status_novo", nullable = false, length = 25)
    private StatusChamado statusNovo;

    @Column(name = "nivel_destino", nullable = false)
    private Integer nivelDestino;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "responsavel_id")
    private UsuarioIntegrado responsavel;

    @Column(name = "data_hora", nullable = false)
    private LocalDateTime dataHora = LocalDateTime.now();

    public HistoricoStatus(
            ChamadoAgrupado chamado,
            StatusChamado statusAnterior,
            StatusChamado statusNovo,
            Integer nivelDestino,
            UsuarioIntegrado responsavel) {
        this.chamado = chamado;
        this.statusAnterior = statusAnterior;
        this.statusNovo = statusNovo;
        this.nivelDestino = nivelDestino;
        this.responsavel = responsavel;
        this.dataHora = LocalDateTime.now();
    }
}
