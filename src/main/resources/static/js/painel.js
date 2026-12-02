document.addEventListener('DOMContentLoaded', async () => {
    // Base URL Dinâmica
    const API_BASE_URL = window.API_BASE_URL || (
        ['localhost', '127.0.0.1'].includes(window.location.hostname)
            ? 'http://localhost:8080'
            : window.location.origin
    );
    const API_BASE = `${API_BASE_URL}/api`;

    // Validação inicial do Token JWT
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = 'auth.html';
        return;
    }

    let usuarioLogado = null;
    let enderecoUsuarioMemoria = null;

    function escaparHTML(texto) {
        if (!texto) return '';
        return texto.toString().replace(/[&<>'"]/g, (tag) => {
            const caracteres = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            };
            return caracteres[tag] || tag;
        });
    }

    function obterChavesEndereco(usuario) {
        const chaves = [];
        if (usuario?.id) chaves.push(`enderecoUsuario_${usuario.id}`);
        if (usuario?.email) {
            chaves.push(`enderecoUsuario_email_${encodeURIComponent(usuario.email.trim().toLowerCase())}`);
        }
        return chaves;
    }

    // Elementos de Perfil e Header
    const userNameElem = document.getElementById('user-name');
    const welcomeNameElem = document.getElementById('welcome-name');
    const userEmailElem = document.getElementById('user-email');
    const userRoleElem = document.getElementById('user-role');
    const userAvatarElem = document.getElementById('user-avatar');
    const btnSelecionarFotoPerfil = document.getElementById('btn-selecionar-foto-perfil');
    const headerCityElem = document.getElementById('header-user-city');
    const notificacoesLista = document.getElementById('notificacoes-lista');
    const notificacoesNaoLidas = document.getElementById('notificacoes-nao-lidas');
    const notificacoesStatus = document.getElementById('notificacoes-status');
    const btnAtualizarNotificacoes = document.getElementById('btn-atualizar-notificacoes');
    let notificacoes = [];

    // Elementos de Modais do Perfil e Endereço
    const modalPerfil = document.getElementById('modal-perfil');
    const btnAbrirPerfil = document.getElementById('btn-abrir-modal-perfil');
    const btnFecharPerfil = document.getElementById('btn-fechar-modal-perfil');
    const btnCancelarPerfil = document.getElementById('btn-cancelar-perfil');
    const formEditarPerfil = document.getElementById('form-editar-perfil');
    const editNome = document.getElementById('edit-nome');
    const editFotoFile = document.getElementById('edit-foto-file');
    const editFotoPreview = document.getElementById('edit-foto-preview');

    const modalEndereco = document.getElementById('modal-endereco');
    const btnAbrirEndereco = document.getElementById('btn-abrir-modal-endereco');
    const btnFecharEndereco = document.getElementById('btn-fechar-modal-endereco');
    const btnCancelarEndereco = document.getElementById('btn-cancelar-endereco');
    const formEndereco = document.getElementById('form-endereco');
    const enderecoContainer = document.getElementById('endereco-info-container');

    // Logout
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            localStorage.removeItem('usuario');
            localStorage.removeItem('token');
            window.location.href = 'auth.html';
        });
    }

    // 1. CARREGAR IDENTIDADE DO USUÁRIO
    async function carregarUsuario() {
        const currentToken = localStorage.getItem('token');
        if (!currentToken) {
            window.location.href = 'auth.html';
            return;
        }

        try {
            const localUser = localStorage.getItem('usuario');
            if (localUser && localUser !== 'undefined') {
                usuarioLogado = JSON.parse(localUser);
            }
        } catch (e) {
            console.error('Erro ao ler localStorage:', e);
        }

        try {
            const res = await fetch(`${API_BASE}/usuarios/me`, { 
                headers: { 'Authorization': `Bearer ${currentToken}` }
            });

            if (res.ok) {
                const userBackend = await res.json();
                usuarioLogado = { ...usuarioLogado, ...userBackend };
                localStorage.setItem('usuario', JSON.stringify(usuarioLogado));
            } else if (res.status === 401 || res.status === 403) {
                localStorage.removeItem('usuario');
                localStorage.removeItem('token');
                window.location.href = 'auth.html';
                return;
            }
        } catch (err) {
            console.warn('Servidor inacessível, mantendo dados em cache.');
        }

        if (!usuarioLogado || (!usuarioLogado.id && !usuarioLogado.email)) {
            window.location.href = 'auth.html';
            return;
        }

        atualizarInterfacePerfil();
        carregarEnderecoUsuario();
        await carregarNotificacoes();
    }

    function atualizarInterfacePerfil() {
        if (!usuarioLogado) return;
        if (userNameElem) userNameElem.innerText = usuarioLogado.nome || 'Usuário';
        if (welcomeNameElem) welcomeNameElem.innerText = usuarioLogado.nome ? usuarioLogado.nome.split(' ')[0] : 'Usuário';
        if (userEmailElem) userEmailElem.innerText = usuarioLogado.email || '';
        if (userRoleElem) userRoleElem.innerText = usuarioLogado.tipo || usuarioLogado.role || 'Usuário';
        if (userAvatarElem && (usuarioLogado.fotoPerfil || usuarioLogado.fotoUrl)) {
            userAvatarElem.src = usuarioLogado.fotoPerfil || usuarioLogado.fotoUrl;
        }
        if (headerCityElem && usuarioLogado.cidade) {
            headerCityElem.innerText = `${usuarioLogado.cidade.toUpperCase()} ${usuarioLogado.estado ? usuarioLogado.estado.toUpperCase() : 'MG'}`;
        }
    }

    // 2. BUSCAR E RENDERIZAR ENDEREÇO DO USUÁRIO
    function carregarEnderecoUsuario() {
        const chavesEndereco = obterChavesEndereco(usuarioLogado);
        for (const chave of chavesEndereco) {
            try {
                const cacheLocal = localStorage.getItem(chave);
                if (!cacheLocal) continue;

                enderecoUsuarioMemoria = JSON.parse(cacheLocal);
                if (enderecoUsuarioMemoria?.logradouro) {
                    renderizarEnderecoUsuario(enderecoUsuarioMemoria);
                    return;
                }
            } catch (error) {
                console.warn('Erro ao ler endereço do cache:', error);
            }
        }

        renderizarEnderecoUsuario(null);
    }

    function renderizarEnderecoUsuario(end) {
        if (!enderecoContainer) return;
        if (!end || !end.logradouro) {
            enderecoContainer.innerHTML = '<p class="empty-message text-sm text-brand-textSecondary">Nenhum endereço cadastrado no momento.</p>';
            return;
        }

        enderecoContainer.innerHTML = `
            <div class="bg-[#fcfbf9] p-4 rounded-xl border border-[#dfd7c8] text-sm text-brand-textPrimary space-y-1">
                <p><strong>Logradouro:</strong> ${escaparHTML(end.logradouro)}, Nº ${escaparHTML(end.numero)} ${end.complemento ? ' - ' + escaparHTML(end.complemento) : ''}</p>
                <p><strong>Bairro:</strong> ${escaparHTML(end.bairro)} | <strong>Cidade:</strong> ${escaparHTML(end.cidade)} ${escaparHTML(end.estado)}</p>
                <p><strong>CEP:</strong> ${escaparHTML(end.cep)}</p>
            </div>
        `;
    }

    function renderizarNotificacoes() {
        if (!notificacoesLista) return;

        const quantidadeNaoLidas = notificacoes.filter(notificacao => !notificacao.lida).length;
        if (notificacoesNaoLidas) {
            notificacoesNaoLidas.textContent = String(quantidadeNaoLidas);
            notificacoesNaoLidas.classList.toggle('hidden', quantidadeNaoLidas === 0);
        }

        if (notificacoes.length === 0) {
            notificacoesLista.innerHTML = '<p class="text-sm text-brand-textSecondary">Você não tem notificações no momento.</p>';
            return;
        }

        notificacoesLista.innerHTML = notificacoes.map(notificacao => {
            const data = notificacao.criadoEm ? new Date(notificacao.criadoEm) : null;
            const dataFormatada = data && !Number.isNaN(data.getTime())
                ? data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                : '';
            const linkAnuncio = notificacao.anuncioId
                ? `<a href="detalhes-imovel.html?id=${encodeURIComponent(notificacao.anuncioId)}" class="text-xs font-bold text-brand-green underline">Ver anúncio</a>`
                : '';
            const acaoLida = notificacao.lida
                ? ''
                : `<button type="button" data-notificacao-ler="${escaparHTML(notificacao.id)}" class="text-xs font-bold text-brand-green underline">Marcar como lida</button>`;

            return `
                <article class="rounded-xl border border-[#dfd7c8] ${notificacao.lida ? 'bg-[#fcfbf9]' : 'bg-brand-cream'} p-4">
                    <p class="text-sm text-brand-textPrimary">${escaparHTML(notificacao.mensagem)}</p>
                    <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
                        ${dataFormatada ? `<time class="text-xs text-brand-textSecondary">${escaparHTML(dataFormatada)}</time>` : ''}
                        <div class="flex items-center gap-3">${linkAnuncio}${acaoLida}</div>
                    </div>
                </article>`;
        }).join('');
    }

    async function carregarNotificacoes() {
        if (!notificacoesLista) return;
        if (!usuarioLogado?.id) {
            notificacoesLista.innerHTML = '<p class="text-sm text-red-700">Não foi possível identificar seu perfil para carregar as notificações.</p>';
            return;
        }

        notificacoesLista.innerHTML = '<p class="text-sm text-brand-textSecondary">Carregando notificações...</p>';
        try {
            const response = await fetch(
                `${API_BASE}/notificacoes/usuario/${encodeURIComponent(usuarioLogado.id)}`,
                { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } }
            );
            if (!response.ok) {
                throw new Error(`Falha ao carregar notificações (HTTP ${response.status}).`);
            }

            const resultado = await response.json();
            if (!Array.isArray(resultado)) {
                throw new Error('A API retornou um formato inesperado para as notificações.');
            }
            notificacoes = resultado;
            renderizarNotificacoes();
            if (notificacoesStatus) notificacoesStatus.textContent = '';
        } catch (error) {
            console.error('Não foi possível carregar as notificações do perfil:', error);
            notificacoesLista.innerHTML = '<p class="text-sm text-red-700">Não foi possível carregar as notificações. Tente novamente.</p>';
        }
    }

    btnAtualizarNotificacoes?.addEventListener('click', carregarNotificacoes);
    notificacoesLista?.addEventListener('click', async evento => {
        const botao = evento.target.closest('[data-notificacao-ler]');
        if (!botao) return;

        botao.disabled = true;
        if (notificacoesStatus) notificacoesStatus.textContent = '';
        try {
            const response = await fetch(
                `${API_BASE}/notificacoes/${encodeURIComponent(botao.dataset.notificacaoLer)}/ler`,
                { method: 'PATCH', headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } }
            );
            if (!response.ok) {
                throw new Error(`Falha ao marcar notificação como lida (HTTP ${response.status}).`);
            }
            notificacoes = notificacoes.map(notificacao => (
                notificacao.id === botao.dataset.notificacaoLer
                    ? { ...notificacao, lida: true }
                    : notificacao
            ));
            renderizarNotificacoes();
        } catch (error) {
            console.error('Não foi possível atualizar a notificação:', error);
            if (notificacoesStatus) notificacoesStatus.textContent = 'Não foi possível marcar a notificação como lida. Tente novamente.';
            botao.disabled = false;
        }
    });

    // 3. EDITAR PERFIL (PUT /api/usuarios/me)
    function abrirModalPerfil(selecionarFoto = false) {
        if (editNome) editNome.value = usuarioLogado?.nome || '';
        const editTelefone = document.getElementById('edit-telefone');
        if (editTelefone) editTelefone.value = usuarioLogado?.telefone || '';
        if (editFotoFile) editFotoFile.value = '';
        if (editFotoPreview) {
            const foto = usuarioLogado?.fotoPerfil || usuarioLogado?.fotoUrl;
            if (foto) {
                editFotoPreview.src = foto;
                editFotoPreview.classList.remove('hidden');
            } else {
                editFotoPreview.classList.add('hidden');
            }
        }
        if (modalPerfil) modalPerfil.classList.remove('hidden');
        if (selecionarFoto) editFotoFile?.click();
    }

    if (btnAbrirPerfil) {
        btnAbrirPerfil.addEventListener('click', () => abrirModalPerfil());
    }
    if (btnSelecionarFotoPerfil) {
        btnSelecionarFotoPerfil.addEventListener('click', () => abrirModalPerfil(true));
    }

    function fecharModalPerfil() {
        if (modalPerfil) modalPerfil.classList.add('hidden');
    }
    if (btnFecharPerfil) btnFecharPerfil.onclick = fecharModalPerfil;
    if (btnCancelarPerfil) btnCancelarPerfil.onclick = fecharModalPerfil;

    if (editFotoFile) {
        editFotoFile.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
                    file.size > 5 * 1024 * 1024) {
                    alert('Envie uma imagem JPEG, PNG ou WebP de até 5 MB.');
                    editFotoFile.value = '';
                    return;
                }
                if (editFotoPreview) {
                    editFotoPreview.src = URL.createObjectURL(file);
                    editFotoPreview.classList.remove('hidden');
                }
            }
        });
    }

    if (formEditarPerfil) {
        formEditarPerfil.addEventListener('submit', async (e) => {
            e.preventDefault();
            const currentToken = localStorage.getItem('token');
            const nomeVal = editNome?.value.trim();

            if (!nomeVal || nomeVal.length < 3) {
                return alert('O nome deve ter pelo menos 3 caracteres.');
            }

            try {
                const file = editFotoFile?.files[0];
                if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
                    file.size > 5 * 1024 * 1024)) {
                    return alert('Envie uma imagem JPEG, PNG ou WebP de até 5 MB.');
                }

                let fotoPerfil = usuarioLogado?.fotoPerfil || usuarioLogado?.fotoUrl || null;
                if (file) {
                    const formData = new FormData();
                    formData.append('file', file);

                    const uploadResponse = await fetch(`${API_BASE}/usuarios/me/foto`, {
                        method: 'PUT',
                        headers: { 'Authorization': `Bearer ${currentToken}` },
                        body: formData
                    });
                    if (!uploadResponse.ok) {
                        const erro = await uploadResponse.json().catch(() => ({}));
                        return alert(erro.message || erro.erro || 'Erro ao enviar a foto de perfil.');
                    }
                    const usuarioComFoto = await uploadResponse.json();
                    fotoPerfil = usuarioComFoto.fotoPerfil;
                }

                const telefoneVal = document.getElementById('edit-telefone')?.value.trim() || '';
                const telefoneDigitos = telefoneVal.replace(/\D/g, '');
                if (telefoneDigitos && (telefoneDigitos.length < 10 || telefoneDigitos.length > 13)) {
                    return alert('Informe um telefone válido com DDD.');
                }

                const payload = { nome: nomeVal, fotoPerfil, telefone: telefoneDigitos || null };
                const res = await fetch(`${API_BASE}/usuarios/me`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${currentToken}`
                    },
                    body: JSON.stringify(payload)
                });

                if (res.ok) {
                    const usuarioAtualizado = await res.json();
                    usuarioLogado = { ...usuarioLogado, ...usuarioAtualizado };
                    localStorage.setItem('usuario', JSON.stringify(usuarioLogado));
                    atualizarInterfacePerfil();
                    alert('Perfil atualizado com sucesso!');
                    fecharModalPerfil();
                } else {
                    const erro = await res.json().catch(() => ({}));
                    alert(erro.message || 'Erro ao atualizar perfil.');
                }
            } catch (err) {
                console.error(err);
                alert('Erro de conexão ao atualizar perfil.');
            }
        });
    }

    // 4. SALVAR ENDEREÇO LOCAL DO PERFIL
    if (btnAbrirEndereco) {
        btnAbrirEndereco.addEventListener('click', () => {
            if (enderecoUsuarioMemoria) {
                document.getElementById('end-cep').value = enderecoUsuarioMemoria.cep || '';
                document.getElementById('end-logradouro').value = enderecoUsuarioMemoria.logradouro || '';
                document.getElementById('end-numero').value = enderecoUsuarioMemoria.numero || '';
                document.getElementById('end-complemento').value = enderecoUsuarioMemoria.complemento || '';
                document.getElementById('end-bairro').value = enderecoUsuarioMemoria.bairro || '';
                document.getElementById('end-cidade').value = enderecoUsuarioMemoria.cidade || '';
                document.getElementById('end-estado').value = enderecoUsuarioMemoria.estado || '';
            }
            if (modalEndereco) modalEndereco.classList.remove('hidden');
        });
    }

    function fecharModalEndereco() {
        if (modalEndereco) modalEndereco.classList.add('hidden');
    }
    if (btnFecharEndereco) btnFecharEndereco.onclick = fecharModalEndereco;
    if (btnCancelarEndereco) btnCancelarEndereco.onclick = fecharModalEndereco;

    if (formEndereco) {
        formEndereco.addEventListener('submit', (e) => {
            e.preventDefault();

            const cepVal = document.getElementById('end-cep')?.value.trim() || '';
            const payload = {
                logradouro: document.getElementById('end-logradouro')?.value.trim(),
                numero: document.getElementById('end-numero')?.value.trim(),
                complemento: document.getElementById('end-complemento')?.value.trim() || null,
                bairro: document.getElementById('end-bairro')?.value.trim(),
                cidade: document.getElementById('end-cidade')?.value.trim(),
                estado: document.getElementById('end-estado')?.value.trim().toUpperCase(),
                cep: cepVal
            };

            try {
                const chavesParaSalvar = obterChavesEndereco(usuarioLogado);
                if (!chavesParaSalvar.length) {
                    throw new Error('Não foi possível identificar o usuário para salvar o endereço.');
                }

                chavesParaSalvar.forEach(chave => localStorage.setItem(chave, JSON.stringify(payload)));
                enderecoUsuarioMemoria = payload;
                renderizarEnderecoUsuario(enderecoUsuarioMemoria);
                alert('Endereço salvo apenas neste navegador.');
                fecharModalEndereco();
            } catch (error) {
                console.error('Erro ao salvar o endereço local do perfil:', error);
                alert(error.message || 'Não foi possível salvar o endereço neste navegador.');
            }
        });
    }

    // Inicialização do Painel
    carregarUsuario();
});