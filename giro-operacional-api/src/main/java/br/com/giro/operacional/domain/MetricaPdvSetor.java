package br.com.giro.operacional.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "metricas_pdv_setor")
public class MetricaPdvSetor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "setor_id", nullable = false)
    private Setor setor;

    @Column(name = "faixa_hora", nullable = false, length = 20)
    private String faixaHora = "GERAL";

    @Column(name = "venda_media_hora", nullable = false, precision = 12, scale = 2)
    private BigDecimal vendaMediaHora;

    @Column(name = "fator_impacto", nullable = false, precision = 5, scale = 4)
    private BigDecimal fatorImpacto;

    @Column(name = "custo_insumo_ref", nullable = false, precision = 12, scale = 2)
    private BigDecimal custoInsumoRef;

    public MetricaPdvSetor(
            Setor setor,
            String faixaHora,
            BigDecimal vendaMediaHora,
            BigDecimal fatorImpacto,
            BigDecimal custoInsumoRef) {
        this.setor = setor;
        this.faixaHora = faixaHora;
        this.vendaMediaHora = vendaMediaHora;
        this.fatorImpacto = fatorImpacto;
        this.custoInsumoRef = custoInsumoRef;
    }
}
