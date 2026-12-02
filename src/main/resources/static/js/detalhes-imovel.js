document.addEventListener('DOMContentLoaded', async () => {
    const API_BASE_URL = window.API_BASE_URL || (
        ['localhost', '127.0.0.1'].includes(window.location.hostname)
            ? 'http://localhost:8080'
            : window.location.origin
    );
    const API_BASE = `${API_BASE_URL}/api`;
    const imagemPadrao = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?q=80&w=800&auto=format&fit=crop';
    const idAnuncio = new URLSearchParams(window.location.search).get('id');
    const loadingState = document.getElementById('loading-state');
    const conteudoImovel = document.getElementById('imovel-conteudo');
    const token = localStorage.getItem('token');

    function escaparHTML(valor) {
        return String(valor ?? '').replace(/[&<>'"]/g, caractere => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        })[caractere]);
    }

    async function requisitarJson(caminho, autenticado = false) {
        const headers = { Accept: 'application/json' };
        if (autenticado && token) headers.Authorization = `Bearer ${token}`;

        const response = await fetch(`${API_BASE}${caminho}`, { headers });
        if (!response.ok) {
            const error = new Error(`Falha ao carregar ${caminho} (HTTP ${response.status}).`);
            error.status = response.status;
            throw error;
        }
        return response.json();
    }

    function mostrarFalha(mensagem) {
        if (loadingState) {
            loadingState.innerHTML = `<p class="text-red-600 font-bold py-12">${escaparHTML(mensagem)}</p>`;
        }
    }

    if (!idAnuncio) {
        mostrarFalha('ID do anúncio não informado na URL.');
        return;
    }

    let anuncio;
    try {
        anuncio = await requisitarJson(`/anuncios/${encodeURIComponent(idAnuncio)}`, Boolean(token));
    } catch (error) {
        console.error('Erro ao carregar anúncio:', error);
        mostrarFalha('Não foi possível carregar as informações deste anúncio.');
        return;
    }

    let imovel = null;
    let endereco = null;
    let fotos = [];
    let locador = null;
    let erroDetalhes = null;

    if (token && anuncio.imovelId) {
        try {
            imovel = await requisitarJson(`/imoveis/${encodeURIComponent(anuncio.imovelId)}`, true);
            const consultas = await Promise.allSettled([
                imovel.enderecoId
                    ? requisitarJson(`/enderecos/${encodeURIComponent(imovel.enderecoId)}`, true)
                    : Promise.reject(new Error('O imóvel não possui endereço associado.')),
                requisitarJson(`/fotos-imovel/imovel/${encodeURIComponent(imovel.id)}`, true),
                requisitarJson(`/locadores/${encodeURIComponent(imovel.locadorId || anuncio.anuncianteId)}`, true)
            ]);

            if (consultas[0].status === 'fulfilled') {
                endereco = consultas[0].value;
            } else {
                console.error('Não foi possível carregar o endereço:', consultas[0].reason);
            }

            if (consultas[1].status === 'fulfilled' && Array.isArray(consultas[1].value)) {
                fotos = consultas[1].value;
            } else if (consultas[1].status === 'rejected') {
                console.error('Não foi possível carregar as fotos:', consultas[1].reason);
            }

            if (consultas[2].status === 'fulfilled') {
                locador = consultas[2].value;
            } else {
                erroDetalhes = consultas[2].reason;
                if (erroDetalhes.status === 400) {
                    console.info('O anunciante ainda não possui um perfil de locador cadastrado.');
                } else {
                    console.error('Não foi possível carregar os dados de contato:', consultas[2].reason);
                }
            }
        } catch (error) {
            erroDetalhes = error;
            console.error('Não foi possível carregar os dados completos do imóvel:', error);
        }
    }

    let localizacao = null;
    if (anuncio.imovelId) {
        try {
            localizacao = await requisitarJson(`/imoveis/${encodeURIComponent(anuncio.imovelId)}/localizacao`);
        } catch (error) {
            console.error('Não foi possível carregar a localização pública do imóvel:', error);
        }
    }

    renderizarDetalhes(anuncio, imovel, endereco, fotos, locador, erroDetalhes, localizacao);
    configurarComentarios(anuncio);

    function renderizarDetalhes(dadosAnuncio, dadosImovel, dadosEndereco, fotosImovel, dadosLocador, falhaDetalhes, localizacaoImovel) {
        const imovel = dadosAnuncio.imovel || dadosAnuncio;
        const enderecoAnuncio = dadosAnuncio.endereco || imovel.endereco || dadosAnuncio;
        const tipo = dadosImovel?.tipoImovel || imovel.tipoImovel || 'Imóvel';
        const modalidade = dadosAnuncio.modalidade || 'Disponível';
        const modalidadeNormalizada = modalidade.toLocaleUpperCase('pt-BR');
        const titulo = dadosImovel?.titulo || imovel.titulo || `${tipo} para ${modalidade.toLocaleLowerCase('pt-BR')}`;
        const descricao = dadosImovel?.descricao || imovel.descricao || 'O anunciante não informou uma descrição.';
        const preco = Number(dadosAnuncio.valor || 0);

        document.getElementById('imovel-titulo').innerText = titulo;
        renderizarResumoAvaliacao(dadosAnuncio.notaMedia, dadosAnuncio.totalAvaliacoes);
        document.getElementById('badge-modalidade').innerText = modalidade;
        document.getElementById('badge-tipo').innerText = tipo;
        document.getElementById('imovel-descricao').innerText = descricao;
        document.getElementById('imovel-preco').innerText = preco.toLocaleString('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        });
        document.getElementById('imovel-tipo-preco').innerText =
            modalidadeNormalizada === 'VENDA' ? 'Valor de venda' : 'Valor anunciado';

        const enderecoElem = document.getElementById('imovel-endereco');
        const enderecoCompleto = dadosEndereco || enderecoAnuncio;
        const logradouro = [
            enderecoCompleto.logradouro,
            enderecoCompleto.numero
        ].filter(Boolean).join(', ');
        const partesEndereco = [
            logradouro
                ? `${logradouro}${enderecoCompleto.complemento ? ` - ${enderecoCompleto.complemento}` : ''}`
                : '',
            enderecoCompleto.bairro,
            [enderecoCompleto.cidade, enderecoCompleto.estado].filter(Boolean).join(' - '),
            enderecoCompleto.cep ? `CEP ${enderecoCompleto.cep}` : ''
        ].filter(Boolean);
        enderecoElem.innerText = partesEndereco.join(', ') || 'Localização não informada.';

        document.getElementById('spec-quartos').innerText = dadosImovel?.quartos ?? imovel.quartos ?? '-';
        document.getElementById('spec-banheiros').innerText = dadosImovel?.banheiros ?? imovel.banheiros ?? '-';
        document.getElementById('spec-vagas').innerText = dadosImovel?.vagasGaragem ?? imovel.vagasGaragem ?? '-';
        const areaTotal = dadosImovel?.areaTotal ?? imovel.areaTotal;
        document.getElementById('spec-area').innerText = areaTotal != null ? `${areaTotal} m²` : '-';

        if (Number(dadosAnuncio.valorCondominio || 0) > 0) {
            document.getElementById('imovel-condominio').classList.remove('hidden');
            document.getElementById('val-condominio').innerText = Number(dadosAnuncio.valorCondominio).toLocaleString('pt-BR');
        }
        if (Number(dadosAnuncio.valorIptu || 0) > 0) {
            document.getElementById('imovel-iptu').classList.remove('hidden');
            document.getElementById('val-iptu').innerText = Number(dadosAnuncio.valorIptu).toLocaleString('pt-BR');
        }

        const tags = Array.isArray(dadosAnuncio.tags) ? [...dadosAnuncio.tags] : [];
        const aceitaPet = dadosImovel?.aceitaPet ?? dadosAnuncio.aceitaPet;
        if (aceitaPet === true) tags.unshift('Aceita pet');
        document.getElementById('imovel-tags').innerHTML = tags.length
            ? tags.map(tag => `<span class="bg-brand-greenSoft/10 text-brand-green border border-brand-greenSoft/20 text-xs font-semibold px-3 py-1 rounded-full">${escaparHTML(tag)}</span>`).join('')
            : '<span class="text-xs text-stone-400">Nenhum diferencial cadastrado.</span>';

        const listaFotos = Array.isArray(fotosImovel)
            ? [...fotosImovel].sort((a, b) => Number(a.ordem || 0) - Number(b.ordem || 0))
            : [];
        const fotoPrincipal = document.getElementById('foto-principal');
        const fotoDestaque = listaFotos.find(foto => foto.capa && foto.url)
            || listaFotos.find(foto => foto.url)
            || (dadosAnuncio.fotoCapa ? { url: dadosAnuncio.fotoCapa } : null);
        fotoPrincipal.src = fotoDestaque?.url || imagemPadrao;
        fotoPrincipal.alt = fotoDestaque ? 'Foto do imóvel' : 'Imagem ilustrativa de imóvel';
        fotoPrincipal.onerror = () => {
            fotoPrincipal.onerror = null;
            fotoPrincipal.src = imagemPadrao;
        };

        const galeria = document.getElementById('galeria-thumbnails');
        const miniaturas = listaFotos.filter(foto => foto.url);
        if (miniaturas.length === 0 && dadosAnuncio.fotoCapa) {
            miniaturas.push({ url: dadosAnuncio.fotoCapa });
        }
        const indiceDestaque = miniaturas.indexOf(fotoDestaque);
        galeria.classList.toggle('hidden', miniaturas.length < 2);
        galeria.classList.toggle('sm:grid', miniaturas.length >= 2);
        fotoPrincipal.parentElement.classList.toggle('sm:col-span-2', miniaturas.length < 2);
        galeria.innerHTML = miniaturas.map((foto, indice) => `
            <button type="button" class="thumb-foto h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 sm:h-32 sm:w-full ${indice === indiceDestaque ? 'border-brand-green' : 'border-transparent'}" data-foto-indice="${indice}" aria-label="Exibir foto ${indice + 1}">
                <img src="${escaparHTML(foto.url)}" alt="Miniatura do imóvel" class="h-full w-full object-cover">
            </button>
        `).join('');
        galeria.addEventListener('click', evento => {
            const botao = evento.target.closest('[data-foto-indice]');
            if (!botao) return;
            const foto = miniaturas[Number(botao.dataset.fotoIndice)];
            if (!foto) return;
            fotoPrincipal.src = foto.url;
            galeria.querySelectorAll('.thumb-foto').forEach(item => {
                item.classList.toggle('border-brand-green', item === botao);
                item.classList.toggle('border-transparent', item !== botao);
            });
        });

        configurarContato(dadosLocador, titulo, falhaDetalhes, dadosAnuncio);

        if (loadingState) loadingState.classList.add('hidden');
        if (conteudoImovel) conteudoImovel.classList.remove('hidden');
        configurarMapaLocalizacao(localizacaoImovel, partesEndereco.join(', '));
        if (window.location.hash === '#contato') {
            document.getElementById('contato')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }

    async function configurarMapaLocalizacao(localizacao, enderecoCompleto) {
        const secao = document.getElementById('localizacao-mapa-section');
        const mapaElem = document.getElementById('detalhes-mapa');
        const linkMapa = document.getElementById('link-google-maps');
        const status = document.getElementById('detalhes-mapa-status');
        const lista = document.getElementById('locais-proximos');
        let latitude = Number(localizacao?.latitude);
        let longitude = Number(localizacao?.longitude);
        secao.classList.remove('hidden');
        mapaElem.classList.remove('hidden');
        lista.classList.remove('hidden');

        const coordenadasInvalidas = localizacao?.latitude == null ||
            localizacao?.longitude == null ||
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 || latitude > 90 ||
            longitude < -180 || longitude > 180;

        if (coordenadasInvalidas) {
            if (!enderecoCompleto) {
                status.textContent = 'O anunciante ainda não informou a localização deste imóvel.';
                mapaElem.classList.add('hidden');
                linkMapa.classList.add('hidden');
                lista.classList.add('hidden');
                return;
            }

            status.textContent = 'Localizando o endereço no mapa...';
            try {
                const resultado = await window.GoogleMapsImovel.geocodificar(enderecoCompleto);
                latitude = resultado.latitude;
                longitude = resultado.longitude;
            } catch (error) {
                console.error('Não foi possível localizar o endereço no mapa:', error);
                status.textContent = 'Não foi possível localizar o endereço no mapa.';
                mapaElem.classList.add('hidden');
                linkMapa.classList.add('hidden');
                lista.classList.add('hidden');
                return;
            }
        }

        const centro = { lat: latitude, lng: longitude };
        linkMapa.href = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
        linkMapa.classList.remove('hidden');
        try {
            const google = await window.GoogleMapsImovel.carregarGoogleMaps();
            const mapa = new google.Map(mapaElem, {
                center: centro,
                zoom: 15,
                mapTypeControl: false,
                streetViewControl: false,
                fullscreenControl: true
            });
            new google.Marker({ map: mapa, position: centro, title: 'Imóvel anunciado' });
            buscarLocaisProximos(google, mapa, centro, status, lista);
        } catch (error) {
            console.error('Não foi possível carregar o mapa do imóvel:', error);
            status.textContent = error.message;
        }
    }

    function renderizarResumoAvaliacao(notaMedia, totalAvaliacoes) {
        const resumo = document.getElementById('imovel-avaliacao');
        const total = Number(totalAvaliacoes || 0);
        if (total < 1) {
            resumo.textContent = 'Ainda sem avaliações';
            return;
        }

        const media = Number(notaMedia || 0);
        resumo.innerHTML = `<span class="mr-1 text-brand-gold" aria-hidden="true">★</span><strong>${escaparHTML(media.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))}</strong> (${total} ${total === 1 ? 'avaliação' : 'avaliações'})`;
    }

    async function atualizarResumoAvaliacao(anuncioId) {
        const anuncioAtualizado = await requisitarJson(
            `/anuncios/${encodeURIComponent(anuncioId)}`,
            true
        );
        renderizarResumoAvaliacao(anuncioAtualizado.notaMedia, anuncioAtualizado.totalAvaliacoes);
    }

    async function buscarLocaisProximos(google, mapa, centro, status, lista) {
        status.textContent = 'Buscando escolas, hospitais e comércios próximos...';
        try {
            const resposta = await google.places.Place.searchNearby({
                fields: ['displayName', 'formattedAddress', 'location', 'types'],
                locationRestriction: { center: centro, radius: 3000 },
                includedPrimaryTypes: ['school', 'hospital', 'supermarket', 'shopping_mall', 'store'],
                maxResultCount: 20
            });
            const locaisOrdenados = (resposta.places || [])
                .filter(local => local.location)
                .map(local => ({
                    local,
                    distancia: calcularDistanciaMetros(centro, {
                        lat: local.location.lat(),
                        lng: local.location.lng()
                    })
                }))
                .sort((a, b) => a.distancia - b.distancia);

            if (!locaisOrdenados.length) {
                status.textContent = 'Nenhuma escola, hospital ou comércio foi encontrado nos arredores.';
                return;
            }

            locaisOrdenados.forEach(({ local }) => {
                new google.Marker({
                    map: mapa,
                    position: local.location,
                    title: local.displayName?.text || 'Local próximo'
                });
            });

            lista.innerHTML = locaisOrdenados.slice(0, 10).map(({ local, distancia }, indice) => {
                const categoria = local.types?.includes('hospital')
                    ? 'Hospital'
                    : local.types?.includes('school')
                        ? 'Escola'
                        : 'Comércio';
                const distanciaKm = (distancia / 1000).toLocaleString('pt-BR', {
                    maximumFractionDigits: 1
                });
                return `
                    <li>
                        <button type="button" data-local-indice="${indice}" class="w-full rounded-lg border border-[#dfd7c8] p-3 text-left hover:bg-brand-cream">
                            <span class="block text-xs font-bold text-brand-green">${escaparHTML(categoria)} · ${escaparHTML(local.displayName?.text || 'Local próximo')}</span>
                            <span class="mt-1 block text-[11px] text-brand-textSecondary">${escaparHTML(local.formattedAddress || 'Endereço não informado')} · ${escaparHTML(distanciaKm)} km</span>
                        </button>
                    </li>`;
            }).join('');
            lista.classList.remove('hidden');
            status.textContent = `${locaisOrdenados.length} local(is) encontrado(s) em até 3 km. Distâncias aproximadas em linha reta.`;

            lista.addEventListener('click', evento => {
                const botao = evento.target.closest('[data-local-indice]');
                if (!botao) return;
                const selecao = locaisOrdenados[Number(botao.dataset.localIndice)];
                if (!selecao) return;
                mapa.panTo(selecao.local.location);
                mapa.setZoom(17);
            });
        } catch (error) {
            console.error('Não foi possível buscar escolas, hospitais e comércios próximos:', error);
            status.textContent = 'Não foi possível carregar os locais próximos. Tente novamente mais tarde.';
            status.classList.remove('text-brand-textSecondary');
            status.classList.add('bg-brand-gold/10', 'border', 'border-brand-gold/30', 'text-brand-brown', 'rounded-xl', 'p-3');
        }
    }

    function calcularDistanciaMetros(origem, destino) {
        const radianos = graus => graus * Math.PI / 180;
        const diferencaLatitude = radianos(destino.lat - origem.lat);
        const diferencaLongitude = radianos(destino.lng - origem.lng);
        const a = Math.sin(diferencaLatitude / 2) ** 2
            + Math.cos(radianos(origem.lat)) * Math.cos(radianos(destino.lat))
            * Math.sin(diferencaLongitude / 2) ** 2;
        return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    async function configurarComentarios(dadosAnuncio) {
        const secao = document.getElementById('comentarios-section');
        const aviso = document.getElementById('comentarios-aviso');
        const formulario = document.getElementById('form-comentario');
        const texto = document.getElementById('comentario-texto');
        const status = document.getElementById('comentario-status');
        const lista = document.getElementById('lista-comentarios');
        const notaStatus = document.getElementById('avaliacao-nota-status');
        const notas = formulario.querySelectorAll('input[name="avaliacao-nota"]');
        secao.classList.remove('hidden');

        notas.forEach(nota => {
            nota.addEventListener('change', () => {
                const valorSelecionado = Number(nota.value);
                notas.forEach(opcao => {
                    const estrela = opcao.nextElementSibling;
                    const selecionada = Number(opcao.value) <= valorSelecionado;
                    estrela.classList.toggle('text-brand-gold', selecionada);
                    estrela.classList.toggle('text-stone-300', !selecionada);
                });
                notaStatus.textContent = `${valorSelecionado} de 5 estrelas selecionadas.`;
            });
        });

        const usuarioCache = (() => {
            try {
                return JSON.parse(localStorage.getItem('usuario') || 'null');
            } catch (error) {
                console.warn('Não foi possível ler o usuário local para exibir os comentários:', error);
                return null;
            }
        })();

        function exibirAviso(mensagem, linkLogin = false) {
            aviso.textContent = mensagem;
            aviso.classList.remove('hidden');
            if (linkLogin) {
                const link = document.createElement('a');
                link.href = 'auth.html';
                link.className = 'ml-1 font-bold text-brand-green underline';
                link.textContent = 'Entrar';
                aviso.append(' ', link);
            }
        }

        function renderizarComentarios(comentarios) {
            if (!comentarios.length) {
                lista.innerHTML = '<p class="text-sm text-brand-textSecondary">Ainda não há comentários neste anúncio.</p>';
                return;
            }

            lista.innerHTML = comentarios.map(comentario => {
                const data = comentario.criadoEm ? new Date(comentario.criadoEm) : null;
                const dataFormatada = data && !Number.isNaN(data.getTime())
                    ? data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                    : '';
                const nota = Number(comentario.nota);
                const estrelas = Number.isInteger(nota) && nota >= 1 && nota <= 5
                    ? `<span class="text-brand-gold" aria-label="${nota} de 5 estrelas">${'★'.repeat(nota)}<span class="text-stone-300">${'☆'.repeat(5 - nota)}</span></span>`
                    : '';
                return `
                    <article class="rounded-xl border border-[#dfd7c8] bg-[#fcfbf9] p-4">
                        <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                            <div>
                                <h3 class="text-sm font-bold text-brand-green">${escaparHTML(comentario.usuarioNome || 'Usuário')}</h3>
                                ${estrelas ? `<div class="text-sm">${estrelas}</div>` : ''}
                            </div>
                            ${dataFormatada ? `<time class="text-xs text-brand-textSecondary">${escaparHTML(dataFormatada)}</time>` : ''}
                        </div>
                        <p class="whitespace-pre-line break-words text-sm leading-relaxed text-brand-textPrimary">${escaparHTML(comentario.comentario)}</p>
                    </article>`;
            }).join('');
        }

        if (!token) {
            exibirAviso('Entre na sua conta para comentar neste anúncio.', true);
        } else if (usuarioCache?.id && usuarioCache.id === dadosAnuncio.anuncianteId) {
            exibirAviso('Você é o anunciante deste imóvel e não pode comentar no próprio anúncio.');
        } else {
            formulario.classList.remove('hidden');
        }

        try {
            const comentarios = await requisitarJson(`/avaliacoes-anuncio/anuncio/${encodeURIComponent(dadosAnuncio.id)}`);
            renderizarComentarios(Array.isArray(comentarios) ? comentarios : []);
        } catch (error) {
            console.error('Erro ao carregar comentários do anúncio:', error);
            lista.innerHTML = '<p class="text-sm text-red-700">Não foi possível carregar os comentários. Tente novamente mais tarde.</p>';
        }

        formulario.addEventListener('submit', async evento => {
            evento.preventDefault();
            const notaSelecionada = formulario.querySelector('input[name="avaliacao-nota"]:checked');
            if (!notaSelecionada) {
                notaStatus.textContent = 'Selecione uma nota de 1 a 5 estrelas.';
                formulario.querySelector('input[name="avaliacao-nota"]')?.focus();
                return;
            }
            const comentario = texto.value.trim();
            if (!comentario) {
                status.textContent = 'Escreva um comentário antes de enviar.';
                return;
            }

            const botao = formulario.querySelector('button[type="submit"]');
            botao.disabled = true;
            status.textContent = 'Enviando comentário...';

            try {
                const response = await fetch(`${API_BASE}/avaliacoes-anuncio`, {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        anuncioId: dadosAnuncio.id,
                        nota: Number(notaSelecionada.value),
                        comentario
                    })
                });
                const resposta = await response.json().catch(() => ({}));

                if (!response.ok) {
                    if (response.status === 401 || response.status === 403) {
                        status.textContent = 'Sua sessão expirou ou você não tem permissão para comentar.';
                        return;
                    }
                    status.textContent = resposta.erro || resposta.message || 'Não foi possível enviar o comentário.';
                    return;
                }

                texto.value = '';
                notaSelecionada.checked = false;
                notas.forEach(opcao => {
                    opcao.nextElementSibling.classList.remove('text-brand-gold');
                    opcao.nextElementSibling.classList.add('text-stone-300');
                });
                notaStatus.textContent = 'Selecione de 1 a 5 estrelas.';
                status.textContent = 'Comentário publicado com sucesso.';
                try {
                    await atualizarResumoAvaliacao(dadosAnuncio.id);
                } catch (error) {
                    console.error('A avaliação foi publicada, mas a média não pôde ser atualizada:', error);
                    status.textContent = 'Comentário publicado, mas não foi possível atualizar a média agora.';
                }
                try {
                    const comentarios = await requisitarJson(`/avaliacoes-anuncio/anuncio/${encodeURIComponent(dadosAnuncio.id)}`);
                    renderizarComentarios(Array.isArray(comentarios) ? comentarios : []);
                } catch (error) {
                    console.error('Comentário publicado, mas a lista não pôde ser atualizada:', error);
                    lista.innerHTML = '<p class="text-sm text-red-700">Comentário publicado, mas não foi possível atualizar a lista.</p>';
                }
            } catch (error) {
                console.error('Erro ao enviar comentário:', error);
                status.textContent = 'Falha de conexão ao enviar o comentário.';
            } finally {
                botao.disabled = false;
            }
        });
    }

    function configurarContato(dadosLocador, titulo, falhaDetalhes, dadosAnuncio) {
        const dadosContato = document.getElementById('contato-dados-anunciante');
        const cadastroContato = document.getElementById('contato-cadastro');
        const contatoNaoLiberado = !dadosAnuncio?.anuncianteNome
            && !dadosAnuncio?.anuncianteEmail
            && !dadosAnuncio?.anuncianteTelefone
            && !dadosAnuncio?.anuncianteFotoPerfil;
        if (!token || contatoNaoLiberado) {
            dadosContato.classList.add('hidden');
            cadastroContato.classList.remove('hidden');
            return;
        }

        const nomeElem = document.getElementById('proprietario-nome');
        const inicialElem = document.getElementById('proprietario-inicial');
        const fotoElem = document.getElementById('proprietario-foto');
        const emailElem = document.getElementById('proprietario-email');
        const telefoneElem = document.getElementById('proprietario-telefone');
        const formulario = document.getElementById('form-contato-direto');
        const aviso = document.getElementById('contato-indisponivel');
        const mensagemAviso = document.getElementById('contato-mensagem');
        const linkLogin = document.getElementById('link-login-contato');

        const nomeAnunciante = dadosAnuncio?.anuncianteNome || 'Anunciante';
        nomeElem.innerText = nomeAnunciante;
        inicialElem.innerText = nomeAnunciante.charAt(0).toLocaleUpperCase('pt-BR') || 'A';

        if (dadosAnuncio?.anuncianteFotoPerfil) {
            fotoElem.src = dadosAnuncio.anuncianteFotoPerfil;
            fotoElem.alt = `Foto de perfil de ${nomeAnunciante}`;
            fotoElem.classList.remove('hidden');
            inicialElem.classList.add('hidden');
            fotoElem.onerror = () => {
                fotoElem.onerror = null;
                fotoElem.classList.add('hidden');
                inicialElem.classList.remove('hidden');
            };
        }

        if (dadosAnuncio?.anuncianteEmail) {
            emailElem.href = `mailto:${dadosAnuncio.anuncianteEmail}`;
            emailElem.innerText = dadosAnuncio.anuncianteEmail;
            emailElem.classList.remove('hidden');
        }

        const telefone = dadosAnuncio?.anuncianteTelefone || dadosLocador?.whatsapp || dadosLocador?.telefone;
        if (telefone) {
            const numero = String(telefone).replace(/\D/g, '');
            telefoneElem.innerText = formatarTelefone(numero);
            telefoneElem.classList.remove('hidden');
        }

        if (!telefone) {
            mensagemAviso.innerText = falhaDetalhes && falhaDetalhes.status !== 400
                ? 'Não foi possível carregar os dados de contato. Verifique sua sessão e tente novamente.'
                : 'O anunciante ainda não cadastrou telefone ou WhatsApp.';
            aviso.classList.remove('hidden');
            return;
        }

        configurarWhatsapp(telefone, titulo, formulario);
    }

    function formatarTelefone(numero) {
        const local = numero.startsWith('55') && numero.length > 11 ? numero.slice(2) : numero;
        if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
        if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
        return local;
    }

    function configurarWhatsapp(telefone, titulo, formulario) {
        const numero = String(telefone).replace(/\D/g, '');
        const numeroInternacional = numero.startsWith('55') ? numero : `55${numero}`;
        formulario.classList.remove('hidden');
        formulario.addEventListener('submit', evento => {
            evento.preventDefault();
            const nome = document.getElementById('msg-nome').value.trim();
            const texto = document.getElementById('msg-texto').value.trim();
            const mensagem = `Olá, meu nome é ${nome}. Tenho interesse no post "${titulo}" que vi no site Vale Morar. ${texto}`;
            window.open(`https://wa.me/${numeroInternacional}?text=${encodeURIComponent(mensagem)}`, '_blank', 'noopener');
        });
    }
});
