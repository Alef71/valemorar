package br.com.valemorar.domain.avaliacao_anucio.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record AvaliacaoAnuncioCreateDTO(
        UUID anuncioId,
        UUID usuarioId,
        @NotNull @Min(1) @Max(5)
        Short nota,
        @NotBlank @Size(max = 2000)
        String comentario) {
}
