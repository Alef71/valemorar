package br.com.valemorar.domain.anucio.dto;

import br.com.valemorar.domain.anucio.Anuncio;
import br.com.valemorar.domain.endereco.Endereco;
import br.com.valemorar.domain.imovel.Imovel;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class AnuncioResponseDTOTest {

    @Test
    void includesPublicFullAddress() {
        UUID enderecoId = UUID.randomUUID();
        Imovel imovel = new Imovel();
        imovel.setEnderecoId(enderecoId);
        imovel.setTitulo("Casa espaçosa");
        imovel.setDescricao("Casa perto do centro.");

        Anuncio anuncio = new Anuncio();
        anuncio.setImovel(imovel);

        Endereco endereco = new Endereco();
        endereco.setId(enderecoId);
        endereco.setLogradouro("Rua Particular");
        endereco.setNumero("123");
        endereco.setBairro("Centro Histórico");
        endereco.setCidade("Diamantina");
        endereco.setEstado("MG");
        endereco.setCep("39100000");

        AnuncioResponseDTO response = AnuncioResponseDTO.fromEntity(anuncio, endereco);

        assertEquals("Rua Particular", response.logradouro());
        assertEquals("123", response.numero());
        assertNull(response.complemento());
        assertEquals("Centro Histórico", response.bairro());
        assertEquals("Diamantina", response.cidade());
        assertEquals("MG", response.estado());
        assertEquals("39100000", response.cep());
        assertEquals("Casa espaçosa", response.titulo());
        assertEquals("Casa perto do centro.", response.descricao());
    }

    @Test
    void returnsNullLocationWhenAddressDoesNotExist() {
        Anuncio anuncio = new Anuncio();

        AnuncioResponseDTO response = AnuncioResponseDTO.fromEntity(anuncio, null);

        assertNull(response.logradouro());
        assertNull(response.numero());
        assertNull(response.complemento());
        assertNull(response.bairro());
        assertNull(response.cidade());
        assertNull(response.estado());
        assertNull(response.cep());
        assertNull(response.titulo());
        assertNull(response.descricao());
    }

    @Test
    void includesPropertySpecificationsInPublicResponse() {
        Imovel imovel = new Imovel();
        imovel.setBanheiros(2);
        imovel.setVagasGaragem(0);
        imovel.setAreaTotal(85.5);
        Anuncio anuncio = new Anuncio();
        anuncio.setImovel(imovel);

        AnuncioResponseDTO response = AnuncioResponseDTO.fromEntity(anuncio, null);

        assertEquals(2, response.banheiros());
        assertEquals(0, response.vagasGaragem());
        assertEquals(85.5, response.areaTotal());
    }

    @Test
    void returnsNullSpecificationsWhenPropertyDoesNotExist() {
        AnuncioResponseDTO response = AnuncioResponseDTO.fromEntity(new Anuncio(), null);

        assertNull(response.banheiros());
        assertNull(response.vagasGaragem());
        assertNull(response.areaTotal());
    }

    @Test
    void removesAdvertiserContactInformationForVisitors() {
        Anuncio anuncio = new Anuncio();
        AnuncioResponseDTO response = AnuncioResponseDTO.fromEntity(
                anuncio,
                null,
                "Ana",
                "ana@example.com",
                "capa.jpg",
                "perfil.jpg",
                "31999999999");

        AnuncioResponseDTO visitante = response.semDadosDeContato();

        assertNull(visitante.anuncianteNome());
        assertNull(visitante.anuncianteEmail());
        assertNull(visitante.anuncianteFotoPerfil());
        assertNull(visitante.anuncianteTelefone());
        assertEquals("capa.jpg", visitante.fotoCapa());
    }
}
