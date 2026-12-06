package br.com.giro.operacional.domain;

import br.com.giro.operacional.domain.enums.ModuloOperacional;
import br.com.giro.operacional.domain.enums.StatusChamado;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "chamados_agrupados")
public class ChamadoAgrupado {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 40)
    private ModuloOperacional modulo;

    @Column(name = "item_chave", nullable = false, length = 100)
    private String itemChave;

    @Column(nullable = false, length = 160)
    private String titulo;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 25)
    private StatusChamado status = StatusChamado.REPORTADO;

    @Column(name = "nivel_atual", nullable = false)
    private Integer nivelAtual = 1;

    @Column(name = "total_ocorrencias", nullable = false)
    private Integer totalOcorrencias = 1;

    @Column(name = "criado_em", nullable = false)
    private LocalDateTime criadoEm = LocalDateTime.now();

    @Column(name = "sla_limite_em", nullable = false)
    private LocalDateTime slaLimiteEm;

    public ChamadoAgrupado(ModuloOperacional modulo, String itemChave, String titulo, LocalDateTime slaLimiteEm) {
        this.modulo = modulo;
        this.itemChave = itemChave;
        this.titulo = titulo;
        this.status = StatusChamado.REPORTADO;
        this.nivelAtual = 1;
        this.totalOcorrencias = 1;
        this.criadoEm = LocalDateTime.now();
        this.slaLimiteEm = slaLimiteEm;
    }

    public void registrarNovaOcorrencia() {
        this.totalOcorrencias += 1;
    }

    public void atualizarStatus(StatusChamado novoStatus) {
        this.status = novoStatus;
    }

    public void escalarParaNivel(int nivelDestino) {
        if (nivelDestino < 1 || nivelDestino > 3) {
            throw new IllegalArgumentException("Nível de escalonamento deve estar entre 1 e 3.");
        }
        if (nivelDestino > this.nivelAtual) {
            this.nivelAtual = nivelDestino;
        }
    }
}
