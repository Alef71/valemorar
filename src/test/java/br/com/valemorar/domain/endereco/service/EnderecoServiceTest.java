package br.com.valemorar.domain.endereco.service;

import br.com.valemorar.domain.endereco.dto.EnderecoCreateDTO;
import br.com.valemorar.domain.endereco.repository.EnderecoRepository;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class EnderecoServiceTest {

    @Test
    void rejectsIncompleteCoordinates() {
        EnderecoRepository repository = mock(EnderecoRepository.class);
        EnderecoService service = new EnderecoService(repository);
        EnderecoCreateDTO endereco = new EnderecoCreateDTO(
                "Rua das Flores",
                "10",
                null,
                "Centro",
                "Diamantina",
                "MG",
                "39100-000",
                -18.245,
                null);

        assertThrows(IllegalArgumentException.class, () -> service.criar(endereco));
        verifyNoInteractions(repository);
    }
}
