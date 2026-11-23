package br.com.valemorar.domain.imovel.service;

import br.com.valemorar.domain.endereco.Endereco;
import br.com.valemorar.domain.endereco.repository.EnderecoRepository;
import br.com.valemorar.domain.imovel.Imovel;
import br.com.valemorar.domain.imovel.dto.ImovelLocalizacaoResponseDTO;
import br.com.valemorar.domain.imovel.repository.ImovelRepository;
import org.junit.jupiter.api.Test;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ImovelServiceTest {

    @Test
    void returnsCoordinatesFromThePropertyAddress() {
        UUID imovelId = UUID.randomUUID();
        UUID enderecoId = UUID.randomUUID();
        Imovel imovel = new Imovel();
        imovel.setId(imovelId);
        imovel.setEnderecoId(enderecoId);

        Endereco endereco = new Endereco();
        endereco.setId(enderecoId);
        endereco.setLatitude(-18.245);
        endereco.setLongitude(-43.596);

        ImovelRepository imovelRepository = mock(ImovelRepository.class);
        EnderecoRepository enderecoRepository = mock(EnderecoRepository.class);
        when(imovelRepository.findById(imovelId)).thenReturn(Optional.of(imovel));
        when(enderecoRepository.findById(enderecoId)).thenReturn(Optional.of(endereco));
        ImovelService service = new ImovelService(imovelRepository, enderecoRepository);

        ImovelLocalizacaoResponseDTO localizacao = service.buscarLocalizacao(imovelId);

        assertEquals(-18.245, localizacao.latitude());
        assertEquals(-43.596, localizacao.longitude());
    }
}
