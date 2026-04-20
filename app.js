document.addEventListener("DOMContentLoaded", () => {
    // --- 1. CONFIGURATION DE LA CARTE (L.CRS.Simple) ---
    // On estime la taille de l'image de la map à zoom 0 (ex: 8192x8192 pixels)
    const mapSize = 8192;
    const centerPoint = mapSize / 2;
    
    // Initialisation de la map
    const map = L.map('map', {
        crs: L.CRS.Simple,
        minZoom: 0,
        maxZoom: 5,
        zoomControl: false // On la rajoutera en bas à droite pour le HUD
    });

    // Définition des limites de l'image de la carte (pour éviter de scroller dans le vide)
    const bounds = [[0, 0], [mapSize, mapSize]];
    map.setMaxBounds(bounds);
    
    // Contrôle de zoom personnalisé
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // Configuration optimisée pour le repo GTAV-Map-Tiles
    L.tileLayer('assets/tiles/atlas/{z}/{x}/{y}.png', {
        minZoom: 0,
        maxZoom: 5,
        noWrap: true,
        bounds: bounds,
        tms: true, // Inverse l'axe Y pour éviter les chiffres négatifs
        errorTileUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
    }).addTo(map);

    // --- 2. CONVERSION DES COORDONNÉES (GAME <-> MAP) ---
    // Dans GTA V, (0,0) est au centre. Sur notre map simple, le centre est à (4096, 4096).
    // Tu devras ajuster le 'factor' selon le ratio exact de tes tuiles générées.
    const factor = 0.5; // Exemple: si 1 unité GTA = 0.5 pixel au zoom max

    function gameToMap(x, y) {
        // Attention: Leaflet utilise [lat, lng] qui correspond ici à [Y, X] sur l'image
        const mapX = (x * factor) + centerPoint;
        const mapY = (y * factor) + centerPoint;
        return [mapY, mapX];
    }

    function mapToGame(lat, lng) {
        const gameX = (lng - centerPoint) / factor;
        const gameY = (lat - centerPoint) / factor;
        return [gameX, gameY];
    }

    // --- 3. GESTION DES GROUPES ET DES BLIPS ---
    const layerGroups = {
        police: L.layerGroup().addTo(map),
        shops: L.layerGroup().addTo(map),
        zones: L.layerGroup().addTo(map)
    };

    // Fonction pour créer une icône à partir des assets locaux
    function createBlipIcon(filename) {
        return L.icon({
            iconUrl: `assets/blips/${filename}`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
            popupAnchor: [0, -12]
        });
    }

    // --- 4. ANALYSE DE LORE (ZONES DE JURIDICTION) ---
    // Exemple d'un polygone pour délimiter la ville (LSPD)
    const lspdZoneCoords = [
        gameToMap(-1200, -2000), gameToMap(1500, -2000),
        gameToMap(1500, 1000), gameToMap(-1200, 1000)
    ];
    
    L.polygon(lspdZoneCoords, {
        color: '#2A7BEA', // LSPD Blue
        weight: 3,
        dashArray: '10, 10', // Frontières délimitées par des traits
        fillColor: '#2A7BEA',
        fillOpacity: 0.1
    }).addTo(layerGroups.zones).bindPopup("Juridiction : LSPD");

    // Exemple BCSO (Nord)
    const bcsoZoneCoords = [
        gameToMap(-3000, 1000), gameToMap(3000, 1000),
        gameToMap(3000, 6000), gameToMap(-3000, 6000)
    ];
    L.polygon(bcsoZoneCoords, {
        color: '#D4AF37', // BCSO Gold
        weight: 3,
        dashArray: '10, 10',
        fillColor: '#D4AF37',
        fillOpacity: 0.1
    }).addTo(layerGroups.zones).bindPopup("Juridiction : BCSO");


    // --- 5. CHARGEMENT DYNAMIQUE DES DONNÉES JSON ---
    fetch('markers.json')
        .then(response => response.json())
        .then(data => {
            data.forEach(marker => {
                const mapCoords = gameToMap(marker.x, marker.y);
                const icon = createBlipIcon(marker.blipFile);
                
                const leafletMarker = L.marker(mapCoords, { icon: icon })
                    .bindPopup(`<b>${marker.name}</b><br>${marker.description}`);
                
                if (layerGroups[marker.category]) {
                    leafletMarker.addTo(layerGroups[marker.category]);
                }
            });
        });

    // --- 6. DEEP LINKING (URL HASH) ---
    function updateUrl() {
        const center = map.getCenter();
        const gameCoords = mapToGame(center.lat, center.lng);
        const zoom = map.getZoom();
        window.history.replaceState(null, null, `#x=${Math.round(gameCoords[0])}&y=${Math.round(gameCoords[1])}&z=${zoom}`);
    }

    function applyUrlHash() {
        if (!window.location.hash) return map.setView(gameToMap(0, 0), 2);
        
        const params = new URLSearchParams(window.location.hash.substring(1));
        const x = parseFloat(params.get('x'));
        const y = parseFloat(params.get('y'));
        const z = parseInt(params.get('z'));

        if (!isNaN(x) && !isNaN(y) && !isNaN(z)) {
            map.setView(gameToMap(x, y), z);
        } else {
            map.setView(gameToMap(0, 0), 2);
        }
    }

    map.on('moveend', updateUrl);
    applyUrlHash(); // Au chargement

    // --- 7. INTERACTIONS UI/UX (SIDEBAR & CREATION) ---
    // Filtres dynamiques
    document.getElementById('layer-police').addEventListener('change', (e) => {
        e.target.checked ? map.addLayer(layerGroups.police) : map.removeLayer(layerGroups.police);
    });
    document.getElementById('layer-shops').addEventListener('change', (e) => {
        e.target.checked ? map.addLayer(layerGroups.shops) : map.removeLayer(layerGroups.shops);
    });
    document.getElementById('layer-zones').addEventListener('change', (e) => {
        e.target.checked ? map.addLayer(layerGroups.zones) : map.removeLayer(layerGroups.zones);
    });

    // Onglets Sidebar
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn, .tab-content').forEach(el => el.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(tab.dataset.target).classList.add('active');
        });
    });

    // Mode création (Tracking de la souris avec mot de passe)
    let creationMode = false;
    document.getElementById('toggle-creation').addEventListener('click', (e) => {
        // Demande de mot de passe à l'activation
        if (!creationMode) {
            const password = prompt("🔒 Accès restreint. Entrez l'accréditation Dispatch :");
            // Remplace "LSPD2026" par le mot de passe de ton choix
            if (password !== "LSPD2026") {
                alert("❌ Accès refusé. La tentative a été enregistrée.");
                return;
            }
        }

        creationMode = !creationMode;
        e.target.textContent = creationMode ? "Désactiver le tracking GPS" : "Activer le tracking GPS";
        e.target.style.backgroundColor = creationMode ? "#C0392B" : "var(--primary-blue)";
        map.getContainer().style.cursor = creationMode ? 'crosshair' : '';
    });

    map.on('mousemove', (e) => {
        if (creationMode) {
            const gameCoords = mapToGame(e.latlng.lat, e.latlng.lng);
            document.getElementById('coord-x').textContent = gameCoords[0].toFixed(2);
            document.getElementById('coord-y').textContent = gameCoords[1].toFixed(2);
        }
    });
});