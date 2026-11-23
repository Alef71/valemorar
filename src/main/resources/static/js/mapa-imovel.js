(() => {
    let googleMapsPromise;

    async function aguardarBibliotecasGoogleMaps() {
        for (let tentativa = 0; tentativa < 100; tentativa++) {
            if (window.google?.maps?.importLibrary) return window.google.maps;
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        throw new Error('O Google Maps não foi inicializado corretamente.');
    }

    async function carregarGoogleMaps() {
        if (window.google?.maps?.importLibrary) {
            await Promise.all([
                window.google.maps.importLibrary('maps'),
                window.google.maps.importLibrary('marker'),
                window.google.maps.importLibrary('places'),
                window.google.maps.importLibrary('geocoding')
            ]);
            return window.google.maps;
        }
        if (googleMapsPromise) return googleMapsPromise;

        googleMapsPromise = (async () => {
            const apiBaseUrl = window.API_BASE_URL || (
                ['localhost', '127.0.0.1'].includes(window.location.hostname)
                    ? 'http://localhost:8080'
                    : window.location.origin
            );
            const response = await fetch(`${apiBaseUrl}/api/config/google-maps-key`, {
                headers: { Accept: 'application/json' }
            });
            if (!response.ok) {
                throw new Error(`Não foi possível carregar a configuração do Google Maps (HTTP ${response.status}).`);
            }

            const { apiKey } = await response.json();
            if (!apiKey) {
                throw new Error('Google Maps não configurado. Defina GOOGLE_MAPS_API_KEY no ambiente do servidor.');
            }

            await new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&loading=async`;
                script.async = true;
                script.onload = resolve;
                script.onerror = () => reject(new Error('Não foi possível carregar o Google Maps.'));
                document.head.append(script);
            });

            await aguardarBibliotecasGoogleMaps();

            await Promise.all([
                window.google.maps.importLibrary('maps'),
                window.google.maps.importLibrary('marker'),
                window.google.maps.importLibrary('places'),
                window.google.maps.importLibrary('geocoding')
            ]);
            return window.google.maps;
        })().catch(error => {
            googleMapsPromise = null;
            throw error;
        });

        return googleMapsPromise;
    }

    async function geocodificar(endereco) {
        const maps = await carregarGoogleMaps();
        return new Promise((resolve, reject) => {
            new maps.Geocoder().geocode({
                address: endereco,
                componentRestrictions: { country: 'BR' }
            }, (resultados, status) => {
                if (status !== 'OK' || !resultados?.length) {
                    reject(new Error('Não foi possível localizar esse endereço. Confira os dados e tente novamente.'));
                    return;
                }

                const localizacao = resultados[0].geometry.location;
                resolve({
                    latitude: localizacao.lat(),
                    longitude: localizacao.lng(),
                    enderecoFormatado: resultados[0].formatted_address
                });
            });
        });
    }

    window.GoogleMapsImovel = { carregarGoogleMaps, geocodificar };
})();
