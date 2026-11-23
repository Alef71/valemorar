document.addEventListener('DOMContentLoaded', async () => {
    // 1. Configuração da Base URL
    const API_BASE_URL = window.API_BASE_URL || (
        ['localhost', '127.0.0.1'].includes(window.location.hostname)
            ? 'http://localhost:8080'
            : window.location.origin
    );
    const API_BASE = `${API_BASE_URL}/api`;

    // Lista Oficial das 51 Cidades do Vale do Jequitinhonha
    const CIDADES_JEQUITINHONHA = [
        'Almenara', 'Angelândia', 'Araçuaí', 'Aricanduva', 'Berilo', 
        'Cachoeira de Pajeú', 'Capelinha', 'Caraí', 'Carbonita', 'Catuji', 
        'Chapada do Norte', 'Comercinho', 'Coronel Murta', 'Couto de Magalhães de Minas', 
        'Datas', 'Diamantina', 'Divisópolis', 'Felício dos Santos', 'Felisburgo', 
        'Francisco Badaró', 'Gouveia', 'Itamarandiba', 'Itaobim', 'Itinga', 
        'Jequitinhonha', 'Joaíma', 'Jordânia', 'José Gonçalves de Minas', 'Leme do Prado', 
        'Mata Verde', 'Medina', 'Minas Novas', 'Novo Cruzeiro', 'Padre Paraíso', 
        'Palmópolis', 'Pedra Azul', 'Ponto dos Volantes', 'Presidente Kubitschek', 
        'Rubim', 'Salto da Divisa', 'Santa Maria do Salto', 'Santo Antônio do Itambé', 
        'Santo Antônio do Jacinto', 'São Gonçalo do Rio Preto', 'Senador Modestino Gonçalves', 
        'Serro', 'Turmalina', 'Veredinha', 'Virgem da Lapa'
    ];

    // Popula selects de cidades que existirem no DOM
    function popularSelectsCidade() {
        const idsSelect = ['anuncio-cidade', 'end-cidade', 'anuncio-cidade-select'];
        idsSelect.forEach(id => {
            const selectElem = document.getElementById(id);
            if (selectElem && selectElem.tagName === 'SELECT') {
                const valorAtual = selectElem.value;
                selectElem.innerHTML = '<option value="">Selecione uma Cidade do Vale</option>' +
                    CIDADES_JEQUITINHONHA.map(cidade => `<option value="${cidade}">${cidade}</option>`).join('');
                if (valorAtual) selectElem.value = valorAtual;
            }
        });
    }

    popularSelectsCidade();

    // 2. Validação de Autenticação
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = 'auth.html';
        return;
    }

    let usuarioLogado = null;
    let anunciosEmMemoria = [];
    let fotosLista = [];
    let fotosOriginais = [];
    let anuncioEmEdicao = null;
    let imovelEmEdicao = null;
    let enderecoEmEdicao = null;
    let mapaAnuncio = null;
    let marcadorAnuncio = null;

    // Função para extrair a mensagem de erro exata retornada pelo Backend
    async function extrairMensagemErro(response) {
        try {
            const data = await response.json();
            if (typeof data === 'string') return data;

            // Erros de validação padrão do Spring Boot
            if (Array.isArray(data.errors)) {
                return data.errors.map(e => typeof e === 'object' ? `${e.field ? e.field + ': ' : ''}${e.defaultMessage || e.message}` : e).join('\n');
            }

            if (data.errors && typeof data.errors === 'object') {
                return Object.entries(data.errors).map(([k, v]) => `${k}: ${v}`).join('\n');
            }

            return data.message || data.erro || data.error || data.details || `Erro HTTP ${response.status}`;
        } catch (e) {
            return `Erro HTTP ${response.status} (${response.statusText})`;
        }
    }

    async function requisitarApi(caminho, opcoes = {}) {
        const headers = {
            ...(opcoes.headers || {}),
            'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
        };
        const response = await fetch(`${API_BASE}${caminho}`, { ...opcoes, headers });
        if (!response.ok) {
            throw new Error(await extrairMensagemErro(response));
        }
        return response.status === 204 ? null : response.json();
    }

    // Função de Escape HTML para Segurança (XSS)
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

    // Mapeamento de Elementos do DOM
    const btnNovoAnuncio = document.getElementById('btn-novo-anuncio');
    const modalAnuncio = document.getElementById('modal-anuncio');
    const btnFecharModal = document.getElementById('btn-fechar-modal-anuncio');
    const btnCancelarModal = document.getElementById('btn-cancelar-anuncio');
    const formAnuncioModal = document.getElementById('form-anuncio');
    const formAnunciarPagina = document.getElementById('form-anunciar');
    const anunciosContainer = document.getElementById('anuncios-info-container');
    const totalAnunciosElem = document.getElementById('total-anuncios');
    const latitudeInput = document.getElementById('anuncio-latitude');
    const longitudeInput = document.getElementById('anuncio-longitude');
    const mapaAnuncioStatus = document.getElementById('anuncio-mapa-status');
    const camposEnderecoMapa = [
        'anuncio-cep',
        'anuncio-logradouro',
        'anuncio-numero',
        'anuncio-bairro',
        'anuncio-cidade',
        'anuncio-estado'
    ].map(id => document.getElementById(id)).filter(Boolean);

    function atualizarCoordenadas(latitude, longitude, mensagem) {
        latitudeInput.value = String(latitude);
        longitudeInput.value = String(longitude);
        if (mapaAnuncioStatus) mapaAnuncioStatus.textContent = mensagem;
    }

    function obterEnderecoParaMapa() {
        return [
            obterValor('anuncio-logradouro'),
            obterValor('anuncio-numero'),
            obterValor('anuncio-bairro'),
            obterValor('anuncio-cidade'),
            obterValor('anuncio-estado'),
            obterValor('anuncio-cep'),
            'Brasil'
        ].filter(Boolean).join(', ');
    }

    function colocarMarcadorNoMapa(posicao, mensagem) {
        const google = window.google.maps;
        if (!marcadorAnuncio) {
            marcadorAnuncio = new google.Marker({
                map: mapaAnuncio,
                position: posicao,
                draggable: true,
                title: 'Localização do imóvel'
            });
            marcadorAnuncio.addListener('dragend', evento => {
                atualizarCoordenadas(evento.latLng.lat(), evento.latLng.lng(), 'Ponto ajustado. A localização será salva no anúncio.');
            });
        } else {
            marcadorAnuncio.setPosition(posicao);
            marcadorAnuncio.setMap(mapaAnuncio);
        }
        mapaAnuncio.setCenter(posicao);
        mapaAnuncio.setZoom(17);
        atualizarCoordenadas(posicao.lat, posicao.lng, mensagem);
    }

    async function inicializarMapaAnuncio() {
        try {
            const google = await window.GoogleMapsImovel.carregarGoogleMaps();
            const temCoordenadas = latitudeInput.value !== '' && longitudeInput.value !== '';
            const posicaoInicial = temCoordenadas
                ? { lat: Number(latitudeInput.value), lng: Number(longitudeInput.value) }
                : { lat: -17.8, lng: -42.5 };

            if (!mapaAnuncio) {
                mapaAnuncio = new google.Map(document.getElementById('anuncio-mapa'), {
                    center: posicaoInicial,
                    zoom: temCoordenadas ? 16 : 7,
                    mapTypeControl: false,
                    streetViewControl: false,
                    fullscreenControl: true
                });
                mapaAnuncio.addListener('click', evento => {
                    if (evento.latLng) {
                        colocarMarcadorNoMapa(
                            { lat: evento.latLng.lat(), lng: evento.latLng.lng() },
                            'Ponto marcado no mapa. Arraste o marcador para ajustar a posição.'
                        );
                    }
                });
            } else {
                mapaAnuncio.setCenter(posicaoInicial);
                mapaAnuncio.setZoom(temCoordenadas ? 16 : 7);
            }

            if (temCoordenadas) {
                colocarMarcadorNoMapa(posicaoInicial, 'Localização salva. Arraste o marcador se precisar ajustar.');
            } else {
                if (marcadorAnuncio) {
                    marcadorAnuncio.setMap(null);
                    marcadorAnuncio = null;
                }
                if (mapaAnuncioStatus) {
                    mapaAnuncioStatus.textContent = 'Localize o endereço para marcar a casa no mapa.';
                }
            }
        } catch (error) {
            console.error('Não foi possível inicializar o mapa do anúncio:', error);
            if (mapaAnuncioStatus) mapaAnuncioStatus.textContent = error.message;
        }
    }

    const botaoLocalizarImovel = document.getElementById('btn-localizar-imovel');
    if (botaoLocalizarImovel) {
        botaoLocalizarImovel.addEventListener('click', async () => {
            botaoLocalizarImovel.disabled = true;
            if (mapaAnuncioStatus) mapaAnuncioStatus.textContent = 'Localizando endereço...';
            try {
                const campoInvalido = camposEnderecoMapa.find(campo => !campo.checkValidity());
                if (campoInvalido) {
                    campoInvalido.reportValidity();
                    throw new Error('Preencha o endereço completo antes de localizar no mapa.');
                }
                const resultado = await window.GoogleMapsImovel.geocodificar(obterEnderecoParaMapa());
                await inicializarMapaAnuncio();
                colocarMarcadorNoMapa(
                    { lat: resultado.latitude, lng: resultado.longitude },
                    `Endereço localizado: ${resultado.enderecoFormatado}. Confira e ajuste o marcador, se necessário.`
                );
            } catch (error) {
                console.error('Não foi possível localizar o endereço do imóvel:', error);
                if (mapaAnuncioStatus) mapaAnuncioStatus.textContent = error.message;
            } finally {
                botaoLocalizarImovel.disabled = false;
            }
        });
    }

    camposEnderecoMapa.forEach(campo => {
        campo.addEventListener('input', () => {
            latitudeInput.value = '';
            longitudeInput.value = '';
            if (marcadorAnuncio) {
                marcadorAnuncio.setMap(null);
                marcadorAnuncio = null;
            }
            if (mapaAnuncioStatus) {
                mapaAnuncioStatus.textContent = 'O endereço foi alterado. Localize-o novamente para atualizar o ponto do mapa.';
            }
        });
    });

    // Gerenciador de Fotos
    const inputFotoUrl = document.getElementById('foto-url-input');
    const inputFotoArquivo = document.getElementById('foto-arquivo-input');
    const checkFotoCapa = document.getElementById('foto-capa-checkbox');
    const btnAddFoto = document.getElementById('btn-add-foto');
    const containerFotos = document.getElementById('lista-fotos-container');

    function obterTagsSelecionadas() {
        const selecionadas = Array.from(document.querySelectorAll('.anuncio-tag:checked'))
            .map(input => input.value);
        const extras = (document.getElementById('anuncio-tags')?.value || '')
            .split(',')
            .map(tag => tag.trim())
            .filter(Boolean);
        return [...new Set([...selecionadas, ...extras])];
    }

    function definirTagsSelecionadas(tags = []) {
        const valoresSelecionados = new Set(tags.map(tag => tag.toLocaleLowerCase('pt-BR')));
        const tagsPadrao = Array.from(document.querySelectorAll('.anuncio-tag'));
        tagsPadrao.forEach(input => {
            input.checked = valoresSelecionados.has(input.value.toLocaleLowerCase('pt-BR'));
        });

        const tagsConhecidas = new Set(tagsPadrao.map(input => input.value.toLocaleLowerCase('pt-BR')));
        const extras = tags.filter(tag => !tagsConhecidas.has(tag.toLocaleLowerCase('pt-BR')));
        const inputExtras = document.getElementById('anuncio-tags');
        if (inputExtras) inputExtras.value = extras.join(', ');
    }

    // 3. CARREGAR IDENTIDADE DO USUÁRIO
    async function carregarUsuario() {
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
                headers: { 'Authorization': `Bearer ${token}` }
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
            console.warn('Servidor inacessível ao carregar usuário, mantendo cache.');
        }

        if (!usuarioLogado || !usuarioLogado.id) {
            window.location.href = 'auth.html';
            return;
        }

        if (anunciosContainer) {
            carregarMeusAnuncios();
        }
    }

    // 4. BUSCAR ANÚNCIOS DO ANUNCIANTE
    async function carregarMeusAnuncios() {
        if (!usuarioLogado || !usuarioLogado.id || !anunciosContainer) return;

        try {
            const response = await fetch(`${API_BASE}/anuncios/anunciante/${usuarioLogado.id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                const data = await response.json();
                anunciosEmMemoria = data.content || data || [];
                renderizarAnuncios(anunciosEmMemoria);
            } else {
                anunciosContainer.innerHTML = '<p class="empty-message text-sm text-brand-textSecondary">Erro ao carregar seus anúncios.</p>';
            }
        } catch (error) {
            console.error('Erro ao buscar anúncios:', error);
            anunciosContainer.innerHTML = '<p class="empty-message text-sm text-brand-textSecondary">Erro de conexão ao carregar anúncios.</p>';
        }
    }

    // 5. RENDERIZAR LISTA DE ANÚNCIOS
    function renderizarAnuncios(lista) {
        if (totalAnunciosElem) {
            totalAnunciosElem.innerText = lista.length;
        }

        if (!anunciosContainer) return;

        if (lista.length === 0) {
            anunciosContainer.innerHTML = '<p class="empty-message text-sm text-brand-textSecondary">Nenhum anúncio cadastrado no momento.</p>';
            return;
        }

        anunciosContainer.innerHTML = lista.map(anuncio => {
            const tagsFormatted = anuncio.tags && anuncio.tags.length > 0 
                ? anuncio.tags.map(t => `<span class="inline-block bg-brand-cream text-brand-brown text-[10px] font-semibold px-2 py-0.5 rounded-full mr-1 mb-1">${escaparHTML(t)}</span>`).join('')
                : '<em class="text-xs text-gray-400">Nenhuma tag</em>';

            const tipoSeguro = escaparHTML(anuncio.tipoImovel || 'Imóvel');
            const modalidadeSegura = escaparHTML(anuncio.modalidade || 'ALUGUEL');
            const statusSeguro = escaparHTML(anuncio.status || 'ATIVO');
            const corStatus = (anuncio.status || 'ATIVO').toUpperCase() === 'ATIVO'
                ? 'bg-brand-green/10 text-brand-green'
                : 'bg-stone-200 text-stone-700';
            const idSeguro = escaparHTML(anuncio.id);
            const linkDetalhes = `detalhes-imovel.html?id=${encodeURIComponent(anuncio.id)}`;
            const fotoCapa = anuncio.fotoCapa
                ? `<img src="${escaparHTML(anuncio.fotoCapa)}" alt="Foto de capa do imóvel" loading="lazy" class="h-full w-full object-cover" onerror="this.classList.add('hidden');this.nextElementSibling.classList.remove('hidden')">`
                : '';

            return `
                <div class="anuncio-card border border-[#dfd7c8] p-4 rounded-xl mb-4 bg-[#fcfbf9] shadow-sm">
                    <div class="flex items-start gap-3">
                        <a href="${linkDetalhes}" aria-label="Visualizar anúncio de ${tipoSeguro}" class="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-brand-cream">
                            ${fotoCapa}
                            <span class="${fotoCapa ? 'hidden' : ''} material-symbols-outlined text-brand-green text-3xl p-6" aria-hidden="true">home</span>
                        </a>
                        <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap justify-between items-start gap-2 mb-2">
                                <h4 class="font-bold text-brand-textPrimary">${tipoSeguro} (${modalidadeSegura})</h4>
                                <span class="status-badge px-2 py-1 rounded text-xs font-bold ${corStatus}">${statusSeguro}</span>
                            </div>
                            <p class="text-xs text-brand-textSecondary mb-2">
                                <strong>Valor:</strong> R$ ${parseFloat(anuncio.valor || 0).toFixed(2)} |
                                <strong>Condomínio:</strong> R$ ${parseFloat(anuncio.valorCondominio || 0).toFixed(2)} |
                                <strong>IPTU:</strong> R$ ${parseFloat(anuncio.valorIptu || 0).toFixed(2)}
                            </p>
                            <p class="text-xs text-brand-textSecondary mb-2">
                                <strong>Quartos:</strong> ${escaparHTML(anuncio.quartos ?? anuncio.imovel?.quartos ?? 0)} | <strong>Tags:</strong> ${tagsFormatted}
                            </p>
                        </div>
                    </div>
                    <p class="text-[11px] text-gray-500 mt-3 mb-3">
                        <strong>Expira em:</strong> ${anuncio.expiraEm ? new Date(anuncio.expiraEm).toLocaleDateString('pt-BR') : 'Não definida'}
                    </p>
                    <div class="anuncio-actions flex gap-2 flex-wrap">
                        <a href="${linkDetalhes}" class="px-3 py-1 bg-brand-green hover:bg-[#112B1F] text-white text-xs font-bold rounded">Ver anúncio</a>
                        <button class="btn-editar-anuncio px-3 py-1 bg-gray-100 hover:bg-gray-200 text-xs font-bold rounded border" data-id="${idSeguro}">Editar</button>
                        <button class="btn-status-anuncio px-3 py-1 bg-gray-100 hover:bg-gray-200 text-xs font-bold rounded border" data-id="${idSeguro}" data-status="${statusSeguro}">Alterar Status</button>
                        <button class="btn-renovar-anuncio px-3 py-1 bg-gray-100 hover:bg-gray-200 text-xs font-bold rounded border" data-id="${idSeguro}">Renovar (90d)</button>
                        <button class="btn-deletar-anuncio px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded" data-id="${idSeguro}">Excluir</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Eventos Delegados nos Cards de Anúncios
    if (anunciosContainer) {
        anunciosContainer.addEventListener('click', (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;

            const id = btn.getAttribute('data-id');
            if (btn.classList.contains('btn-editar-anuncio')) {
                const item = anunciosEmMemoria.find(a => String(a.id) === String(id));
                if (item) {
                    abrirModalAnuncio(item).catch(error => {
                        console.error('Não foi possível carregar os dados para edição:', error);
                        alert(`Não foi possível abrir a edição: ${error.message}`);
                    });
                }
            } else if (btn.classList.contains('btn-status-anuncio')) {
                const statusAtual = btn.getAttribute('data-status');
                const novoStatus = prompt('Digite o novo status (ATIVO, ALUGADO, INDISPONIVEL):', statusAtual || 'ALUGADO');
                if (novoStatus) alterarStatus(id, novoStatus.toUpperCase());
            } else if (btn.classList.contains('btn-renovar-anuncio')) {
                if (confirm('Deseja renovar este anúncio por mais 90 dias?')) renovarAnuncio(id);
            } else if (btn.classList.contains('btn-deletar-anuncio')) {
                if (confirm('Tem certeza que deseja excluir este anúncio?')) deletarAnuncio(id);
            }
        });
    }

    // 6. GERENCIAMENTO DE FOTOS
    if (btnAddFoto) {
        btnAddFoto.addEventListener('click', () => {
            const url = inputFotoUrl?.value.trim();
            if (!url) return alert('Informe a URL da imagem.');
            if (url.length > 500) return alert('A URL da imagem deve ter no máximo 500 caracteres.');
            if (fotosLista.length >= 6) return alert('Cada anúncio pode ter no máximo 6 fotos.');

            try {
                const urlValidada = new URL(url);
                if (!['http:', 'https:'].includes(urlValidada.protocol)) {
                    throw new Error('protocolo inválido');
                }
            } catch {
                return alert('Informe uma URL de imagem válida iniciada por http:// ou https://.');
            }

            const isCapa = Boolean(checkFotoCapa?.checked);
            if (isCapa) fotosLista.forEach(foto => foto.capa = false);

            fotosLista.push({ url, capa: isCapa, ordem: fotosLista.length });
            if (inputFotoUrl) inputFotoUrl.value = '';
            if (checkFotoCapa) checkFotoCapa.checked = false;
            renderizarFotos();
        });
    }

    if (inputFotoArquivo) {
        inputFotoArquivo.addEventListener('change', () => {
            const arquivos = Array.from(inputFotoArquivo.files || []);
            if (fotosLista.length + arquivos.length > 6) {
                alert('Cada anúncio pode ter no máximo 6 fotos.');
                inputFotoArquivo.value = '';
                return;
            }

            const arquivoInvalido = arquivos.find(arquivo =>
                !['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type) ||
                arquivo.size > 5 * 1024 * 1024
            );
            if (arquivoInvalido) {
                alert('Envie imagens JPEG, PNG ou WebP de até 5 MB cada.');
                inputFotoArquivo.value = '';
                return;
            }

            const marcarCapa = Boolean(checkFotoCapa?.checked) || fotosLista.length === 0;
            arquivos.forEach((file, index) => {
                const previewUrl = URL.createObjectURL(file);
                fotosLista.push({
                    file,
                    previewUrl,
                    url: previewUrl,
                    capa: marcarCapa && index === 0,
                    ordem: fotosLista.length
                });
            });
            if (checkFotoCapa) checkFotoCapa.checked = false;
            inputFotoArquivo.value = '';
            renderizarFotos();
        });
    }

    function renderizarFotos() {
        if (!containerFotos) return;
        if (fotosLista.length === 0) {
            containerFotos.innerHTML = '<p class="col-span-full text-center text-xs text-brand-textSecondary my-auto">Nenhuma foto adicionada ainda.</p>';
            return;
        }

        containerFotos.innerHTML = fotosLista.map((foto, index) => `
            <div class="relative group border rounded-lg overflow-hidden bg-gray-100 h-20">
                <img src="${escaparHTML(foto.previewUrl || foto.url)}" class="w-full h-full object-cover" alt="Foto">
                ${foto.capa ? '<span class="absolute top-1 left-1 bg-brand-gold text-white text-[10px] font-bold px-1.5 py-0.5 rounded">Capa</span>' : ''}
                <button type="button" data-index="${index}" class="btn-remover-foto absolute top-1 right-1 bg-red-600 text-white rounded-full w-5 h-5 text-xs flex items-center justify-center font-bold shadow">&times;</button>
            </div>
        `).join('');
    }

    if (containerFotos) {
        containerFotos.addEventListener('click', (e) => {
            if (e.target.classList.contains('btn-remover-foto')) {
                const index = parseInt(e.target.getAttribute('data-index'), 10);
                if (fotosLista[index]?.previewUrl) URL.revokeObjectURL(fotosLista[index].previewUrl);
                fotosLista.splice(index, 1);
                renderizarFotos();
            }
        });
    }

    // 7. CONTROLE DO MODAL
    if (btnNovoAnuncio) {
        btnNovoAnuncio.addEventListener('click', () => abrirModalAnuncio(null));
    }

    function fecharModal() {
        if (modalAnuncio) modalAnuncio.classList.add('hidden');
    }

    if (btnFecharModal) btnFecharModal.onclick = fecharModal;
    if (btnCancelarModal) btnCancelarModal.onclick = fecharModal;

    async function abrirModalAnuncio(anuncio = null) {
        popularSelectsCidade();

        imovelEmEdicao = null;
        enderecoEmEdicao = null;
        anuncioEmEdicao = anuncio;
        fotosOriginais = [];

        if (anuncio) {
            if (!anuncio.imovelId) {
                throw new Error('A API não retornou o ID do imóvel associado ao anúncio.');
            }

            imovelEmEdicao = await requisitarApi(`/imoveis/${anuncio.imovelId}`);
            if (!imovelEmEdicao.enderecoId) {
                throw new Error('A API não retornou o endereço associado ao imóvel.');
            }

            enderecoEmEdicao = await requisitarApi(`/enderecos/${imovelEmEdicao.enderecoId}`);
            salvarEnderecoAnuncioCache(anuncio.id, enderecoEmEdicao);
            fotosOriginais = await requisitarApi(`/fotos-imovel/imovel/${imovelEmEdicao.id}`);
            if (!Array.isArray(fotosOriginais)) {
                throw new Error('A API retornou um formato inesperado para as fotos do imóvel.');
            }
            fotosLista = fotosOriginais.map(foto => ({ ...foto }));
        } else {
            fotosLista = [];
        }

        const tituloElem = document.getElementById('modal-anuncio-titulo');
        if (tituloElem) tituloElem.innerText = anuncio ? 'Editar Anúncio' : 'Criar Anúncio';

        const elemId = document.getElementById('anuncio-id');
        const elemImovelId = document.getElementById('anuncio-imovel-id');
        const elemEnderecoId = document.getElementById('anuncio-endereco-id');
        if (elemId) elemId.value = anuncio?.id || '';
        if (elemImovelId) elemImovelId.value = imovelEmEdicao?.id || '';
        if (elemEnderecoId) elemEnderecoId.value = enderecoEmEdicao?.id || '';

        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = val;
        };

        setVal('anuncio-titulo', imovelEmEdicao?.titulo || '');
        setVal('anuncio-descricao', imovelEmEdicao?.descricao || '');
        setVal('anuncio-cidade', enderecoEmEdicao?.cidade || '');
        setVal('anuncio-cep', enderecoEmEdicao?.cep || '');
        setVal('anuncio-logradouro', enderecoEmEdicao?.logradouro || '');
        setVal('anuncio-numero', enderecoEmEdicao?.numero || '');
        setVal('anuncio-complemento', enderecoEmEdicao?.complemento || '');
        setVal('anuncio-bairro', enderecoEmEdicao?.bairro || '');
        setVal('anuncio-estado', enderecoEmEdicao?.estado || '');
        setVal('anuncio-latitude', enderecoEmEdicao?.latitude ?? '');
        setVal('anuncio-longitude', enderecoEmEdicao?.longitude ?? '');
        setVal('anuncio-modalidade', anuncio?.modalidade || 'ALUGUEL');
        setVal('anuncio-tipo-imovel', imovelEmEdicao?.tipoImovel || 'RESIDENCIAL');
        setVal('anuncio-quartos', imovelEmEdicao?.quartos ?? 0);
        setVal('anuncio-suites', imovelEmEdicao?.suites ?? 0);
        setVal('anuncio-banheiros', imovelEmEdicao?.banheiros ?? 0);
        setVal('anuncio-vagas', imovelEmEdicao?.vagasGaragem ?? 0);
        setVal('anuncio-area-total', imovelEmEdicao?.areaTotal ?? '');
        setVal('anuncio-area-construida', imovelEmEdicao?.areaConstruida ?? '');
        setVal('anuncio-andar', imovelEmEdicao?.andar ?? 0);
        setVal('anuncio-valor', anuncio?.valor ?? '');
        setVal('anuncio-condominio', imovelEmEdicao?.valorCondominio ?? 0);
        setVal('anuncio-iptu', imovelEmEdicao?.valorIptu ?? 0);
        definirTagsSelecionadas(anuncio?.tags || []);
        document.getElementById('anuncio-mobiliado').checked = Boolean(imovelEmEdicao?.mobiliado);
        document.getElementById('anuncio-aceita-pet').checked = Boolean(imovelEmEdicao?.aceitaPet);

        if (inputFotoUrl) inputFotoUrl.value = '';
        if (inputFotoArquivo) inputFotoArquivo.value = '';
        if (checkFotoCapa) checkFotoCapa.checked = false;

        renderizarFotos();

        if (modalAnuncio) {
            modalAnuncio.classList.remove('hidden');
            inicializarMapaAnuncio();
        }
    }

    function obterValor(id) {
        return document.getElementById(id)?.value?.trim() || '';
    }

    function obterNumero(id) {
        const valor = obterValor(id);
        return valor ? Number(valor) : null;
    }

    function obterCoordenadas() {
        const latitude = obterNumero('anuncio-latitude');
        const longitude = obterNumero('anuncio-longitude');
        return latitude === null || longitude === null ? null : { latitude, longitude };
    }

    function obterEnderecoPayload() {
        return {
            logradouro: obterValor('anuncio-logradouro'),
            numero: obterValor('anuncio-numero'),
            complemento: obterValor('anuncio-complemento') || null,
            bairro: obterValor('anuncio-bairro'),
            cidade: obterValor('anuncio-cidade'),
            estado: obterValor('anuncio-estado').toUpperCase(),
            cep: obterValor('anuncio-cep'),
            ...(obterCoordenadas() || { latitude: null, longitude: null })
        };
    }

    function salvarEnderecoAnuncioCache(anuncioId, endereco) {
        if (!anuncioId) {
            console.warn('Não foi possível vincular o endereço local: a API não retornou o ID do anúncio.');
            return false;
        }

        try {
            localStorage.setItem(`enderecoAnuncio_${anuncioId}`, JSON.stringify(endereco));
            return true;
        } catch (error) {
            console.warn(`Não foi possível guardar o endereço local do anúncio ${anuncioId}:`, error);
            return false;
        }
    }

    function obterImovelPayload(enderecoId) {
        return {
            locadorId: usuarioLogado.id,
            enderecoId,
            titulo: obterValor('anuncio-titulo'),
            descricao: obterValor('anuncio-descricao') || null,
            tipoImovel: document.getElementById('anuncio-tipo-imovel')?.value,
            areaTotal: obterNumero('anuncio-area-total'),
            areaConstruida: obterNumero('anuncio-area-construida'),
            quartos: obterNumero('anuncio-quartos') ?? 0,
            suites: obterNumero('anuncio-suites') ?? 0,
            banheiros: obterNumero('anuncio-banheiros') ?? 0,
            vagasGaragem: obterNumero('anuncio-vagas') ?? 0,
            andar: obterNumero('anuncio-andar') ?? 0,
            mobiliado: Boolean(document.getElementById('anuncio-mobiliado')?.checked),
            aceitaPet: Boolean(document.getElementById('anuncio-aceita-pet')?.checked),
            valorCondominio: obterNumero('anuncio-condominio') ?? 0,
            valorIptu: obterNumero('anuncio-iptu') ?? 0
        };
    }

    function obterAnuncioPayload(imovelId) {
        return {
            imovelId,
            anuncianteId: usuarioLogado.id,
            valor: obterNumero('anuncio-valor'),
            modalidade: document.getElementById('anuncio-modalidade')?.value,
            tags: obterTagsSelecionadas(),
            status: anuncioEmEdicao?.status || 'ATIVO'
        };
    }

    async function sincronizarFotos(imovelId) {
        const idsMantidos = new Set(fotosLista.filter(foto => foto.id).map(foto => String(foto.id)));

        for (const foto of [...fotosOriginais]) {
            if (!idsMantidos.has(String(foto.id))) {
                await requisitarApi(`/fotos-imovel/${foto.id}`, { method: 'DELETE' });
                fotosOriginais = fotosOriginais.filter(original => String(original.id) !== String(foto.id));
            }
        }

        for (const [ordem, foto] of fotosLista.entries()) {
            if (foto.file) {
                const formData = new FormData();
                formData.append('imovelId', imovelId);
                formData.append('file', foto.file);
                formData.append('capa', Boolean(foto.capa));
                formData.append('ordem', ordem);

                const salva = await requisitarApi('/fotos-imovel/upload', {
                    method: 'POST',
                    body: formData
                });
                Object.assign(foto, salva);
                delete foto.file;
                if (foto.previewUrl) {
                    URL.revokeObjectURL(foto.previewUrl);
                    delete foto.previewUrl;
                }
                continue;
            }

            const payload = {
                imovelId,
                url: foto.url,
                capa: Boolean(foto.capa),
                ordem
            };
            const caminho = foto.id ? `/fotos-imovel/${foto.id}` : '/fotos-imovel';
            const method = foto.id ? 'PUT' : 'POST';
            const salva = await requisitarApi(caminho, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            foto.id = salva.id;
            foto.ordem = ordem;
        }

        fotosOriginais = fotosLista.map(foto => ({ ...foto }));
    }

    // 8. PROCESSAR CADASTRO COMPLETO (ENDEREÇO -> IMÓVEL -> ANÚNCIO)
    async function criarAnuncioCompleto(dadosForm) {
        // PASSO 1: CADASTRAR ENDEREÇO
        let cepVal = (dadosForm.cep || '').toString().trim();
        if (!cepVal) {
            cepVal = '35160000';
        }

        const enderecoPayload = {
            logradouro: dadosForm.logradouro || 'Rua Principal',
            numero: dadosForm.numero || '100',
            complemento: dadosForm.complemento || null,
            bairro: dadosForm.bairro || 'Centro',
            cidade: dadosForm.cidade || 'Diamantina',
            estado: (dadosForm.estado || 'MG').toUpperCase(),
            cep: cepVal,
            latitude: dadosForm.latitude ?? null,
            longitude: dadosForm.longitude ?? null
        };

        const resEndereco = await fetch(`${API_BASE}/enderecos`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(enderecoPayload)
        });

        if (!resEndereco.ok) {
            const msgErro = await extrairMensagemErro(resEndereco);
            console.error('Erro backend ao cadastrar endereço:', resEndereco.status, msgErro);
            throw new Error(`Erro ao cadastrar endereço:\n${msgErro}`);
        }

        const enderecoCriado = await resEndereco.json();

        // PASSO 2: CADASTRAR IMÓVEL
        const imovelPayload = {
            locadorId: usuarioLogado.id,
            enderecoId: enderecoCriado.id,
            titulo: dadosForm.titulo || `Imóvel em ${enderecoPayload.cidade}`,
            descricao: dadosForm.descricao || null,
            tipoImovel: dadosForm.tipoImovel || 'RESIDENCIAL',
            areaTotal: dadosForm.areaTotal || null,
            areaConstruida: dadosForm.areaConstruida || null,
            quartos: dadosForm.quartos || 0,
            suites: dadosForm.suites || 0,
            banheiros: dadosForm.banheiros || 0,
            vagasGaragem: dadosForm.vagasGaragem || 0,
            andar: dadosForm.andar || 0,
            mobiliado: dadosForm.mobiliado || false,
            aceitaPet: dadosForm.aceitaPet || false,
            valorCondominio: dadosForm.valorCondominio || 0,
            valorIptu: dadosForm.valorIptu || 0
        };

        const resImovel = await fetch(`${API_BASE}/imoveis`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(imovelPayload)
        });

        if (!resImovel.ok) {
            const msgErro = await extrairMensagemErro(resImovel);
            console.error('Erro backend ao cadastrar imóvel:', resImovel.status, msgErro);
            throw new Error(`Erro ao cadastrar imóvel:\n${msgErro}`);
        }

        const imovelCriado = await resImovel.json();

        // PASSO 3: PUBLICAR ANÚNCIO VINCULADO AO IMÓVEL
        const anuncioPayload = {
            imovelId: imovelCriado.id,
            anuncianteId: usuarioLogado.id,
            valor: dadosForm.valor,
            modalidade: dadosForm.modalidade || 'ALUGUEL',
            tags: dadosForm.tags || [],
            status: 'ATIVO'
        };

        const resAnuncio = await fetch(`${API_BASE}/anuncios`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(anuncioPayload)
        });

        if (!resAnuncio.ok) {
            const msgErro = await extrairMensagemErro(resAnuncio);
            console.error('Erro backend ao cadastrar anúncio:', resAnuncio.status, msgErro);
            throw new Error(`Erro ao publicar anúncio:\n${msgErro}`);
        }

        const anuncioCriado = await resAnuncio.json();
        const enderecoCacheSalvo = salvarEnderecoAnuncioCache(
            anuncioCriado.id,
            { ...enderecoPayload, id: enderecoCriado.id }
        );
        const avisoEndereco = enderecoCacheSalvo
            ? null
            : 'O anúncio foi publicado, mas o endereço não ficou salvo neste navegador.';

        try {
            await sincronizarFotos(imovelCriado.id);
            return { anuncio: anuncioCriado, aviso: avisoEndereco };
        } catch (error) {
            console.error('O anúncio foi criado, mas houve falha ao salvar uma ou mais fotos:', error);
            return {
                anuncio: anuncioCriado,
                aviso: [
                    avisoEndereco,
                    `O anúncio foi publicado, mas uma ou mais fotos não foram salvas. Você pode tentar novamente ao editar o anúncio. Detalhe: ${error.message}`
                ].filter(Boolean).join('\n')
            };
        }
    }

    // 9. SUBMIT DO FORMULÁRIO DO MODAL
    if (formAnuncioModal) {
        formAnuncioModal.addEventListener('submit', async (e) => {
            e.preventDefault();

            if (!usuarioLogado || !usuarioLogado.id) {
                return alert('Erro ao identificar usuário logado.');
            }

            const id = document.getElementById('anuncio-id')?.value;
            const isUpdate = Boolean(id);
            const btnSubmit = formAnuncioModal.querySelector('button[type="submit"]');
            if (btnSubmit) btnSubmit.disabled = true;

            try {
                const valorRaw = parseFloat(document.getElementById('anuncio-valor')?.value);
                if (isNaN(valorRaw) || valorRaw <= 0) {
                    throw new Error('Por favor, informe um valor válido para o anúncio.');
                }
                const coordenadas = obterCoordenadas();
                if (latitudeInput && !coordenadas) {
                    throw new Error('Localize o endereço e marque a posição do imóvel no mapa antes de salvar.');
                }

                if (isUpdate) {
                    const imovelId = document.getElementById('anuncio-imovel-id')?.value;
                    const enderecoId = document.getElementById('anuncio-endereco-id')?.value;
                    if (!imovelId || !enderecoId) {
                        throw new Error('Não foi possível identificar o imóvel e o endereço deste anúncio.');
                    }

                    await requisitarApi(`/enderecos/${enderecoId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(obterEnderecoPayload())
                    });
                    await requisitarApi(`/imoveis/${imovelId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(obterImovelPayload(enderecoId))
                    });

                    const payloadUpdate = obterAnuncioPayload(imovelId);
                    payloadUpdate.valor = valorRaw;

                    const response = await fetch(`${API_BASE}/anuncios/${id}`, {
                        method: 'PUT',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify(payloadUpdate)
                    });

                    if (response.ok) {
                        const enderecoCacheSalvo = salvarEnderecoAnuncioCache(
                            id,
                            { ...obterEnderecoPayload(), id: enderecoId }
                        );
                        const avisos = enderecoCacheSalvo
                            ? []
                            : ['O anúncio foi atualizado, mas o endereço não ficou salvo neste navegador.'];
                        try {
                            await sincronizarFotos(imovelId);
                        } catch (error) {
                            console.error('O anúncio foi atualizado, mas houve falha ao sincronizar as fotos:', error);
                            avisos.push(`O anúncio foi atualizado, mas uma ou mais fotos não foram sincronizadas. Detalhe: ${error.message}`);
                        }
                        alert(avisos.join('\n') || 'Anúncio atualizado com sucesso!');
                        fecharModal();
                        carregarMeusAnuncios();
                    } else {
                        const msgErro = await extrairMensagemErro(response);
                        throw new Error(`Erro ao atualizar anúncio:\n${msgErro}`);
                    }
                } else {
                    // Novo cadastro
                    const tagsArray = obterTagsSelecionadas();

                    const getVal = (id) => document.getElementById(id)?.value?.trim() || '';

                    const dadosForm = {
                        cep: getVal('anuncio-cep') || getVal('end-cep') || '35160000',
                        logradouro: getVal('anuncio-logradouro') || getVal('end-logradouro') || 'Rua Principal',
                        numero: getVal('anuncio-numero') || getVal('end-numero') || '100',
                        complemento: getVal('anuncio-complemento') || getVal('end-complemento') || '',
                        bairro: getVal('anuncio-bairro') || getVal('end-bairro') || 'Centro',
                        cidade: getVal('anuncio-cidade') || getVal('end-cidade') || 'Diamantina',
                        estado: getVal('anuncio-estado') || getVal('end-estado') || 'MG',
                        latitude: coordenadas?.latitude ?? null,
                        longitude: coordenadas?.longitude ?? null,
                        
                        titulo: getVal('anuncio-titulo'),
                        descricao: getVal('anuncio-descricao'),
                        tipoImovel: document.getElementById('anuncio-tipo-imovel')?.value || 'RESIDENCIAL',
                        areaTotal: parseFloat(getVal('anuncio-area-total')) || null,
                        areaConstruida: parseFloat(getVal('anuncio-area-construida')) || null,
                        quartos: parseInt(getVal('anuncio-quartos'), 10) || 0,
                        suites: parseInt(getVal('anuncio-suites'), 10) || 0,
                        banheiros: parseInt(getVal('anuncio-banheiros'), 10) || 0,
                        vagasGaragem: parseInt(getVal('anuncio-vagas'), 10) || 0,
                        andar: parseInt(getVal('anuncio-andar'), 10) || 0,
                        mobiliado: document.getElementById('anuncio-mobiliado')?.checked || false,
                        aceitaPet: document.getElementById('anuncio-aceita-pet')?.checked || false,
                        valorCondominio: parseFloat(getVal('anuncio-condominio')) || 0,
                        valorIptu: parseFloat(getVal('anuncio-iptu')) || 0,
                        
                        valor: valorRaw,
                        modalidade: document.getElementById('anuncio-modalidade')?.value || 'ALUGUEL',
                        tags: tagsArray
                    };

                    const resultado = await criarAnuncioCompleto(dadosForm);
                    alert(resultado.aviso || 'Imóvel e anúncio cadastrados com sucesso!');
                    fecharModal();
                    carregarMeusAnuncios();
                }
            } catch (err) {
                console.error('Erro ao salvar anúncio:', err);
                alert(err.message || 'Falha ao salvar o anúncio.');
            } finally {
                if (btnSubmit) btnSubmit.disabled = false;
            }
        });
    }

    // 10. SUBMIT DO FORMULÁRIO DA PÁGINA COMPLETA
    if (formAnunciarPagina) {
        formAnunciarPagina.addEventListener('submit', async (e) => {
            e.preventDefault();

            if (!usuarioLogado || !usuarioLogado.id) {
                return alert('Erro ao identificar usuário logado.');
            }

            const btnSubmit = formAnunciarPagina.querySelector('button[type="submit"]');
            if (btnSubmit) btnSubmit.disabled = true;

            try {
                const valorRaw = parseFloat(document.getElementById('anuncio-valor')?.value);
                if (isNaN(valorRaw) || valorRaw <= 0) {
                    throw new Error('Por favor, informe um valor válido para o anúncio.');
                }

                const tagsArray = obterTagsSelecionadas();

                const getVal = (id) => document.getElementById(id)?.value?.trim() || '';

                const dadosForm = {
                    cep: getVal('anuncio-cep') || '35160000',
                    logradouro: getVal('anuncio-logradouro') || 'Rua Principal',
                    numero: getVal('anuncio-numero') || '100',
                    complemento: getVal('anuncio-complemento'),
                    bairro: getVal('anuncio-bairro') || 'Centro',
                    cidade: getVal('anuncio-cidade') || 'Diamantina',
                    estado: getVal('anuncio-estado') || 'MG',
                    latitude: obterCoordenadas()?.latitude ?? null,
                    longitude: obterCoordenadas()?.longitude ?? null,
                    
                    titulo: getVal('anuncio-titulo'),
                    descricao: getVal('anuncio-descricao'),
                    tipoImovel: document.getElementById('anuncio-tipo-imovel')?.value || 'RESIDENCIAL',
                    areaTotal: parseFloat(getVal('anuncio-area-total')) || null,
                    areaConstruida: parseFloat(getVal('anuncio-area-construida')) || null,
                    quartos: parseInt(getVal('anuncio-quartos'), 10) || 0,
                    suites: parseInt(getVal('anuncio-suites'), 10) || 0,
                    banheiros: parseInt(getVal('anuncio-banheiros'), 10) || 0,
                    vagasGaragem: parseInt(getVal('anuncio-vagas'), 10) || 0,
                    andar: parseInt(getVal('anuncio-andar'), 10) || 0,
                    mobiliado: document.getElementById('anuncio-mobiliado')?.checked || false,
                    aceitaPet: document.getElementById('anuncio-aceita-pet')?.checked || false,
                    valorCondominio: parseFloat(getVal('anuncio-condominio')) || 0,
                    valorIptu: parseFloat(getVal('anuncio-iptu')) || 0,
                    
                    valor: valorRaw,
                    modalidade: document.getElementById('anuncio-modalidade')?.value || 'ALUGUEL',
                    tags: tagsArray
                };

                const resultado = await criarAnuncioCompleto(dadosForm);
                alert(resultado.aviso || 'Imóvel e anúncio cadastrados com sucesso!');
                window.location.href = 'painel.html';

            } catch (err) {
                console.error('Erro na publicação do anúncio:', err);
                alert(err.message || 'Ocorreu um erro ao processar seu anúncio.');
            } finally {
                if (btnSubmit) btnSubmit.disabled = false;
            }
        });
    }

    // 11. AÇÕES AUXILIARES DE API (STATUS, RENOVAR, EXCLUIR)
    async function alterarStatus(id, novoStatus) {
        try {
            const response = await fetch(`${API_BASE}/anuncios/${id}/status?status=${encodeURIComponent(novoStatus)}`, {
                method: 'PATCH',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                alert('Status alterado com sucesso!');
                carregarMeusAnuncios();
            } else {
                alert('Não foi possível alterar o status.');
            }
        } catch (err) {
            alert('Erro de conexão ao alterar status.');
        }
    }

    async function renovarAnuncio(id) {
        try {
            const response = await fetch(`${API_BASE}/anuncios/${id}/renovar`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                alert('Anúncio renovado por mais 90 dias!');
                carregarMeusAnuncios();
            } else {
                alert('Não foi possível renovar o anúncio.');
            }
        } catch (err) {
            alert('Erro de conexão ao renovar anúncio.');
        }
    }

    async function deletarAnuncio(id) {
        try {
            const response = await fetch(`${API_BASE}/anuncios/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.status === 204 || response.ok) {
                alert('Anúncio deletado com sucesso.');
                carregarMeusAnuncios();
            } else {
                alert('Não foi possível deletar o anúncio.');
            }
        } catch (err) {
            alert('Erro de conexão ao deletar anúncio.');
        }
    }

    // Inicialização do Script
    carregarUsuario();
});