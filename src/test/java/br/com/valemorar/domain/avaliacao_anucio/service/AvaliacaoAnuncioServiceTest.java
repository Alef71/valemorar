package br.com.valemorar.domain.avaliacao_anucio.service;

import br.com.valemorar.domain.anucio.Anuncio;
import br.com.valemorar.domain.anucio.repository.AnuncioRepository;
import br.com.valemorar.domain.avaliacao_anucio.AvaliacaoAnuncio;
import br.com.valemorar.domain.avaliacao_anucio.dto.AvaliacaoAnuncioCreateDTO;
import br.com.valemorar.domain.avaliacao_anucio.dto.AvaliacaoAnuncioResponseDTO;
import br.com.valemorar.domain.avaliacao_anucio.repository.AvaliacaoAnuncioRepository;
import br.com.valemorar.domain.notificacao.dto.NotificacaoCreateDTO;
import br.com.valemorar.domain.notificacao.service.NotificacaoService;
import br.com.valemorar.domain.usuario.Usuario;
import br.com.valemorar.domain.usuario.repository.UsuarioRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AvaliacaoAnuncioServiceTest {

    @AfterEach
    void limparContextoDeSeguranca() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void criaComentarioComUsuarioAutenticadoEPermiteAnuncioDeOutraPessoa() {
        UUID usuarioId = UUID.randomUUID();
        UUID usuarioInformadoNoPayload = UUID.randomUUID();
        UUID anuncioId = UUID.randomUUID();
        Usuario usuario = usuario(usuarioId, "Pessoa Comentarista");
        autenticar(usuario);

        UUID anuncianteId = UUID.randomUUID();
        Anuncio anuncio = new Anuncio();
        anuncio.setId(anuncioId);
        anuncio.setAnuncianteId(anuncianteId);

        AvaliacaoAnuncioRepository repository = mock(AvaliacaoAnuncioRepository.class);
        AnuncioRepository anuncioRepository = mock(AnuncioRepository.class);
        UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
        NotificacaoService notificacaoService = mock(NotificacaoService.class);
        List<AvaliacaoAnuncio> avaliacoes = new ArrayList<>();
        AvaliacaoAnuncio avaliacaoExistente = new AvaliacaoAnuncio();
        avaliacaoExistente.setNota((short) 4);
        avaliacoes.add(avaliacaoExistente);
        when(anuncioRepository.findById(anuncioId)).thenReturn(Optional.of(anuncio));
        when(repository.save(any(AvaliacaoAnuncio.class)))
                .thenAnswer(invocation -> {
                    AvaliacaoAnuncio salvo = invocation.getArgument(0);
                    avaliacoes.add(salvo);
                    return salvo;
                });
        when(repository.findByAnuncioId(anuncioId)).thenAnswer(invocation -> List.copyOf(avaliacoes));

        AvaliacaoAnuncioService service = new AvaliacaoAnuncioService(
                repository, anuncioRepository, usuarioRepository, notificacaoService);
        AvaliacaoAnuncioResponseDTO response = service.criar(
                new AvaliacaoAnuncioCreateDTO(anuncioId, usuarioInformadoNoPayload, (short) 5, " Ótimo imóvel "));

        var avaliacaoCaptor = org.mockito.ArgumentCaptor.forClass(AvaliacaoAnuncio.class);
        verify(repository).save(avaliacaoCaptor.capture());
        assertEquals(usuarioId, avaliacaoCaptor.getValue().getUsuarioId());
        assertEquals(anuncioId, avaliacaoCaptor.getValue().getAnuncioId());
        assertEquals("Ótimo imóvel", avaliacaoCaptor.getValue().getComentario());
        assertEquals((short) 5, response.nota());
        assertEquals(new BigDecimal("4.50"), anuncio.getNotaMedia());
        assertEquals(2, anuncio.getTotalAvaliacoes());
        assertEquals("Pessoa Comentarista", response.usuarioNome());

        var notificacaoCaptor = org.mockito.ArgumentCaptor.forClass(NotificacaoCreateDTO.class);
        verify(notificacaoService).criar(notificacaoCaptor.capture());
        assertEquals(anuncianteId, notificacaoCaptor.getValue().usuarioId());
        assertEquals(anuncioId, notificacaoCaptor.getValue().anuncioId());
        assertEquals("COMENTARIO_ANUNCIO", notificacaoCaptor.getValue().tipo());
        assertEquals("Pessoa Comentarista comentou no seu anúncio \"seu imóvel\".",
                notificacaoCaptor.getValue().mensagem());
    }

    @Test
    void impedeAnuncianteDeComentarNoProprioAnuncio() {
        UUID usuarioId = UUID.randomUUID();
        UUID anuncioId = UUID.randomUUID();
        autenticar(usuario(usuarioId, "Anunciante"));

        Anuncio anuncio = new Anuncio();
        anuncio.setId(anuncioId);
        anuncio.setAnuncianteId(usuarioId);

        AvaliacaoAnuncioRepository repository = mock(AvaliacaoAnuncioRepository.class);
        AnuncioRepository anuncioRepository = mock(AnuncioRepository.class);
        UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
        when(anuncioRepository.findById(anuncioId)).thenReturn(Optional.of(anuncio));

        AvaliacaoAnuncioService service = criarService(repository, anuncioRepository, usuarioRepository);

        assertThrows(IllegalArgumentException.class, () -> service.criar(
                new AvaliacaoAnuncioCreateDTO(anuncioId, null, (short) 5, "Meu anúncio")));
        verify(repository, never()).save(any(AvaliacaoAnuncio.class));
    }

    @Test
    void recusaCriacaoSemUsuarioAutenticado() {
        UUID anuncioId = UUID.randomUUID();
        AvaliacaoAnuncioRepository repository = mock(AvaliacaoAnuncioRepository.class);
        AnuncioRepository anuncioRepository = mock(AnuncioRepository.class);
        UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
        AvaliacaoAnuncioService service = criarService(repository, anuncioRepository, usuarioRepository);

        assertThrows(IllegalStateException.class, () -> service.criar(
                new AvaliacaoAnuncioCreateDTO(anuncioId, UUID.randomUUID(), (short) 5, "Comentário")));
        verify(repository, never()).save(any(AvaliacaoAnuncio.class));
    }

    @Test
    void recusaNotasForaDoIntervaloDeUmaAteCincoEstrelas() {
        AvaliacaoAnuncioRepository repository = mock(AvaliacaoAnuncioRepository.class);
        AnuncioRepository anuncioRepository = mock(AnuncioRepository.class);
        UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
        AvaliacaoAnuncioService service = criarService(repository, anuncioRepository, usuarioRepository);

        assertThrows(IllegalArgumentException.class, () -> service.criar(
                new AvaliacaoAnuncioCreateDTO(UUID.randomUUID(), null, (short) 6, "Comentário")));
        verify(repository, never()).save(any(AvaliacaoAnuncio.class));
    }

    @Test
    void atualizaMediaQuandoAvaliacaoEEditada() {
        UUID usuarioId = UUID.randomUUID();
        UUID anuncioId = UUID.randomUUID();
        UUID avaliacaoId = UUID.randomUUID();
        autenticar(usuario(usuarioId, "Pessoa Comentarista"));

        Anuncio anuncio = new Anuncio();
        anuncio.setId(anuncioId);
        AvaliacaoAnuncio avaliacao = new AvaliacaoAnuncio();
        avaliacao.setId(avaliacaoId);
        avaliacao.setAnuncioId(anuncioId);
        avaliacao.setUsuarioId(usuarioId);
        avaliacao.setNota((short) 2);

        AvaliacaoAnuncioRepository repository = mock(AvaliacaoAnuncioRepository.class);
        AnuncioRepository anuncioRepository = mock(AnuncioRepository.class);
        UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
        when(repository.findById(avaliacaoId)).thenReturn(Optional.of(avaliacao));
        when(repository.save(any(AvaliacaoAnuncio.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(repository.findByAnuncioId(anuncioId)).thenReturn(List.of(avaliacao));
        when(anuncioRepository.findById(anuncioId)).thenReturn(Optional.of(anuncio));

        AvaliacaoAnuncioService service = criarService(repository, anuncioRepository, usuarioRepository);
        service.atualizar(avaliacaoId,
                new AvaliacaoAnuncioCreateDTO(anuncioId, null, (short) 5, "Atualização"));

        assertEquals(new BigDecimal("5.00"), anuncio.getNotaMedia());
        assertEquals(1, anuncio.getTotalAvaliacoes());
    }

    @Test
    void zeraMediaQuandoUltimaAvaliacaoEExcluida() {
        UUID usuarioId = UUID.randomUUID();
        UUID anuncioId = UUID.randomUUID();
        UUID avaliacaoId = UUID.randomUUID();
        autenticar(usuario(usuarioId, "Pessoa Comentarista"));

        Anuncio anuncio = new Anuncio();
        anuncio.setId(anuncioId);
        anuncio.setNotaMedia(new BigDecimal("4.00"));
        anuncio.setTotalAvaliacoes(1);
        AvaliacaoAnuncio avaliacao = new AvaliacaoAnuncio();
        avaliacao.setId(avaliacaoId);
        avaliacao.setAnuncioId(anuncioId);
        avaliacao.setUsuarioId(usuarioId);
        avaliacao.setNota((short) 4);

        AvaliacaoAnuncioRepository repository = mock(AvaliacaoAnuncioRepository.class);
        AnuncioRepository anuncioRepository = mock(AnuncioRepository.class);
        UsuarioRepository usuarioRepository = mock(UsuarioRepository.class);
        when(repository.findById(avaliacaoId)).thenReturn(Optional.of(avaliacao));
        when(repository.findByAnuncioId(anuncioId)).thenReturn(List.of());
        when(anuncioRepository.findById(anuncioId)).thenReturn(Optional.of(anuncio));

        AvaliacaoAnuncioService service = criarService(repository, anuncioRepository, usuarioRepository);
        service.deletar(avaliacaoId);

        assertEquals(BigDecimal.ZERO, anuncio.getNotaMedia());
        assertEquals(0, anuncio.getTotalAvaliacoes());
    }

    private Usuario usuario(UUID id, String nome) {
        Usuario usuario = new Usuario();
        usuario.setId(id);
        usuario.setNome(nome);
        return usuario;
    }

    private AvaliacaoAnuncioService criarService(
            AvaliacaoAnuncioRepository repository,
            AnuncioRepository anuncioRepository,
            UsuarioRepository usuarioRepository) {
        return new AvaliacaoAnuncioService(
                repository,
                anuncioRepository,
                usuarioRepository,
                mock(NotificacaoService.class));
    }

    private void autenticar(Usuario usuario) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(usuario, null, List.of()));
    }
}
