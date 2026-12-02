package br.com.valemorar.domain.notificacao.service;

import br.com.valemorar.domain.notificacao.Notificacao;
import br.com.valemorar.domain.notificacao.repository.NotificacaoRepository;
import br.com.valemorar.domain.usuario.Usuario;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class NotificacaoServiceTest {

    @AfterEach
    void limparContextoDeSeguranca() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void impedeUsuarioDeLerNotificacaoDeOutroPerfil() {
        UUID notificacaoId = UUID.randomUUID();
        Notificacao notificacao = new Notificacao();
        notificacao.setId(notificacaoId);
        notificacao.setUsuarioId(UUID.randomUUID());

        Usuario usuarioAutenticado = new Usuario();
        usuarioAutenticado.setId(UUID.randomUUID());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(usuarioAutenticado, null, List.of()));

        NotificacaoRepository repository = mock(NotificacaoRepository.class);
        when(repository.findById(notificacaoId)).thenReturn(Optional.of(notificacao));
        NotificacaoService service = new NotificacaoService(repository);

        assertThrows(AccessDeniedException.class, () -> service.buscarPorId(notificacaoId));
    }
}
