// ========================================
// MARATHON ASSISTANT
// Leaflet + OpenStreetMap + Overpass API
// ========================================


// MAP VARIABLES

let map;
let userLocation = null;
let userMarker = null;
let manualLocation = false;   // true if the user picked a point by clicking the map

let markers = null;

let searchController = null;


// DEFAULT LOCATION: BELGRADE
// Used only if the user's location is unavailable.

const belgrade = {
    lat: 44.8176,
    lng: 20.4633
};


// SEARCH SETTINGS

const INITIAL_RADIUS = 1000;
const EXTENDED_RADIUS = 20000;
const MAX_RESULTS = 10;


// OPENSTREETMAP SEARCH TAGS

const searchTypes = {

    cafe: {
        tag: '["amenity"="cafe"]',
        name: "kafić"
    },

    restaurant: {
        tag: '["amenity"="restaurant"]',
        name: "restoran"
    },

    toilet: {
        tag: '["amenity"="toilets"]',
        name: "WC"
    },

    trash: {
        tag: '["amenity"="waste_basket"]',
        name: "otpadna korpa"
    }

};


// ========================================
// INITIALIZE MAP
// ========================================

function initMap() {

    const mapElement = document.getElementById("map");

    if (typeof L === "undefined") {
        mapElement.textContent =
            "Greška: Leaflet mapa nije učitana. Proverite internet konekciju.";

        console.error("Leaflet library is not loaded.");
        return;
    }

    // Safety net: a Leaflet map needs a height, otherwise it is invisible
    if (mapElement.offsetHeight === 0) {
        mapElement.style.height = "450px";
    }

    // The map is created ONLY ONCE
    map = L.map("map").setView(
        [belgrade.lat, belgrade.lng],
        14
    );

    // CARTO basemap (OpenStreetMap data). Works even when the page is
    // opened as a local file, unlike tile.openstreetmap.org (403 error).
    L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
        {
            attribution:
                '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
            subdomains: "abcd",
            maxZoom: 20
        }
    ).addTo(map);

    markers = L.featureGroup().addTo(map);

    // Get user's actual location
    getUserLocation();

    // Allow user to select a location manually
    map.on("click", function (event) {

        manualLocation = true;

        userLocation = {
            lat: event.latlng.lat,
            lng: event.latlng.lng
        };

        setUserMarker(userLocation);

        document.getElementById("results").textContent =
            "Nova lokacija je izabrana. Sada možete pretraživati objekte.";

    });

    // Fixes grey/blank map if the container size changed after loading
    setTimeout(() => map.invalidateSize(), 300);

}


// ========================================
// SET USER MARKER
// ========================================

function setUserMarker(location) {

    if (userMarker) {
        map.removeLayer(userMarker);
    }

    userMarker = L.marker([
        location.lat,
        location.lng
    ])
    .addTo(map)
    .bindPopup("Vaša izabrana lokacija");

}


// ========================================
// FALLBACK: USE BELGRADE IF LOCATION IS UNAVAILABLE
// ========================================

function useBelgradeFallback() {

    if (userLocation) return;

    userLocation = null;

    document.getElementById("results").textContent =
        "Lokacija nije dostupna. Dozvolite pristup lokaciji ili kliknite na mapu da izaberete lokaciju.";

}


// ========================================
// GET USER LOCATION
// ========================================

function getUserLocation() {

    if (!navigator.geolocation) {
        console.log("Geolocation is not supported.");
        useBelgradeFallback();
        return;
    }

    navigator.geolocation.getCurrentPosition(

        (position) => {

            // Do not override a point the user already chose on the map
            if (manualLocation) {
                return;
            }

            userLocation = {
                lat: position.coords.latitude,
                lng: position.coords.longitude
            };

            map.setView([
                userLocation.lat,
                userLocation.lng
            ], 15);

            setUserMarker(userLocation);

        },

        (error) => {

            console.log(
                "Location unavailable. You can select a location on the map."
            );

            useBelgradeFallback();

        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000
        }

    );

}


// ========================================
// SEARCH BUTTONS
// ========================================

document.querySelectorAll(".search-btn").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll(".search-btn").forEach(btn => {
            btn.classList.remove("active");
        });

        button.classList.add("active");

        const type = button.dataset.type;

        searchPlaces(type);

    });

});


// ========================================
// GET CURRENT LOCATION FOR SEARCH
// ========================================

function requestLocation() {

    return new Promise((resolve, reject) => {

        if (!navigator.geolocation) {

            reject(new Error("Geolocation is not supported."));

            return;

        }

        navigator.geolocation.getCurrentPosition(

            position => {

                resolve({
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                });

            },

            error => reject(error),

            {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 60000
            }

        );

    });

}


// ========================================
// CREATE OVERPASS QUERY
// ========================================

function createOverpassQuery(type, radius) {

    const tag = searchTypes[type].tag;

    return `

        [out:json][timeout:60];

        (
            node(around:${radius},${userLocation.lat},${userLocation.lng})${tag};

            way(around:${radius},${userLocation.lat},${userLocation.lng})${tag};

            relation(around:${radius},${userLocation.lat},${userLocation.lng})${tag};
        );

        out center tags;

    `;

}


// ========================================
// REQUEST OBJECTS FROM OVERPASS
// ========================================

async function fetchPlaces(type, radius, signal) {

    const query = createOverpassQuery(type, radius);

    const response = await fetch(
        "https://overpass-api.de/api/interpreter",
        {
            method: "POST",

            headers: {
                "Content-Type": "application/x-www-form-urlencoded"
            },

            body: "data=" + encodeURIComponent(query),

            signal: signal
        }
    );

    if (!response.ok) {

        throw new Error(
            "Overpass API error: " + response.status
        );

    }

    const data = await response.json();

    return data.elements || [];

}


// ========================================
// SEARCH NEARBY PLACES
// ========================================

async function searchPlaces(type) {

    const results = document.getElementById("results");

    if (!searchTypes[type]) {
        return;
    }


    // Cancel previous search

    if (searchController) {
        searchController.abort();
    }

    searchController = new AbortController();

    const signal = searchController.signal;


    results.textContent = "Pretraživanje objekata u blizini...";


    // Get location if not available

    if (!userLocation) {

        try {

            userLocation = await requestLocation();

            map.setView([
                userLocation.lat,
                userLocation.lng
            ], 15);

            setUserMarker(userLocation);

        } catch (error) {

            // Location denied: use Belgrade so the buttons still work
            useBelgradeFallback();

        }

    }


    // Clear old markers

    markers.clearLayers();


    try {

        // FIRST SEARCH: 1 KM
        results.textContent =
    "Pretraživanje u radijusu od 1 km...";

let elements = await fetchPlaces(
    type,
    INITIAL_RADIUS,
    signal
);

let places = normalizePlaces(
    elements,
    INITIAL_RADIUS
);

let usedRadius = INITIAL_RADIUS;


// EXTEND SEARCH IF NO VALID RESULTS

if (places.length === 0) {

    results.textContent =
        "Nema objekata u radijusu od 1 km. Proširujemo pretragu na 20 km...";

    elements = await fetchPlaces(
        type,
        EXTENDED_RADIUS,
        signal
    );

    places = normalizePlaces(
        elements,
        EXTENDED_RADIUS
    );

    usedRadius = EXTENDED_RADIUS;

}


// NO RESULTS

if (places.length === 0) {

    results.textContent =
        "Nema pronađenih objekata u radijusu od 20 km.";

    return;

}


// DISPLAY RESULTS

displayResults(places, usedRadius);

getAIRecommendations(type, places);



        // SECOND SEARCH: 20 KM IF NOTHING WAS FOUND
       function normalizePlaces(elements, radius) {

    return elements.map(place => {

        const lat = place.lat ?? place.center?.lat;
        const lng = place.lon ?? place.center?.lon;

        if (
            typeof lat !== "number" ||
            typeof lng !== "number"
        ) {
            return null;
        }

        const distance = calculateDistance(
            userLocation,
            { lat, lng }
        );

        if (distance > radius) return null;

        return {
            name: place.tags?.name || "Nepoznat objekat",
            lat,
            lng,
            distance,
            address: getAddress(place.tags || {})
        };

    })
    .filter(Boolean)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_RESULTS);

}


        // Convert OSM elements into places

        const places = elements.map(place => {

            const lat = place.lat ?? place.center?.lat;

            const lng = place.lon ?? place.center?.lon;


            if (lat === undefined || lng === undefined) {
                return null;
            }


            const distance = calculateDistance(
                userLocation,
                {
                    lat: lat,
                    lng: lng
                }
            );


            return {

                name: place.tags?.name || "Nepoznat objekat",

                lat: lat,

                lng: lng,

                distance: distance,

                address: getAddress(place.tags || {})

            };

        })


        // Keep only places inside the selected radius

        .filter(place =>
            place !== null &&
            place.distance <= usedRadius
        )


        // Sort from nearest to farthest

        .sort((a, b) =>
            a.distance - b.distance
        )


        // Display maximum 10 places

        .slice(0, MAX_RESULTS);


        // No results even after extended search

        if (places.length === 0) {

            results.textContent =
                "Nema pronađenih objekata u radijusu od 20 km.";

            return;

        }


        // Display places

        displayResults(places, usedRadius);
        getAIRecommendations(type, places);


    } catch (error) {

        if (error.name === "AbortError") {
            return;
        }

        console.error(error);

        results.textContent =
            "Došlo je do greške prilikom pretrage. Pokušajte ponovo.";

    }

}


// ========================================
// GET ADDRESS
// ========================================

function getAddress(tags) {

    const street = tags["addr:street"];

    const number = tags["addr:housenumber"];

    const city = tags["addr:city"];

    let address = "";

    if (street) {
        address += street;
    }

    if (number) {
        address += " " + number;
    }

    if (city) {
        address += ", " + city;
    }

    return address || "Adresa nije dostupna";

}


// ========================================
// DISPLAY RESULTS
// ========================================

function displayResults(places, usedRadius) {

    const results = document.getElementById("results");

    results.innerHTML = "";


    // Search radius information

    const heading = document.createElement("p");

    heading.textContent =
        `Pronađeno objekata: ${places.length}. Radijus pretrage: ${usedRadius / 1000} km.`;

    results.appendChild(heading);


    // Create markers and cards

    places.forEach(place => {

        const marker = L.marker([
            place.lat,
            place.lng
        ]);

        marker.bindPopup(`

            <strong>${escapeHTML(place.name)}</strong>

            <br>

            ${escapeHTML(place.address)}

            <br>

            ${place.distance} m

        `);

        marker.addTo(markers);


        const card = document.createElement("div");

        card.className = "place-card";


        const name = document.createElement("strong");

        name.textContent = place.name;


        const address = document.createElement("p");

        address.textContent = place.address;


        const distance = document.createElement("p");

        distance.textContent =
            place.distance >= 1000
                ? (place.distance / 1000).toFixed(1) + " km udaljeno"
                : place.distance + " m udaljeno";


        const link = document.createElement("a");

        link.href =
            `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=18/${place.lat}/${place.lng}`;

        link.target = "_blank";

        link.rel = "noopener noreferrer";

        link.textContent = "Prikaži na mapi";


        card.appendChild(name);

        card.appendChild(address);

        card.appendChild(distance);

        card.appendChild(link);


        results.appendChild(card);


    });


    // Fit map to results

    const bounds = markers.getBounds();

    if (bounds.isValid()) {

        map.fitBounds(bounds, {

            padding: [40, 40],

            maxZoom: 16

        });

    }

}


// ========================================
// DISTANCE CALCULATION
// ========================================

function calculateDistance(point1, point2) {

    const R = 6371000;

    const lat1 = point1.lat * Math.PI / 180;

    const lat2 = point2.lat * Math.PI / 180;

    const deltaLat =
        (point2.lat - point1.lat) * Math.PI / 180;

    const deltaLng =
        (point2.lng - point1.lng) * Math.PI / 180;


    const a =

        Math.sin(deltaLat / 2) ** 2 +

        Math.cos(lat1) * Math.cos(lat2) *

        Math.sin(deltaLng / 2) ** 2;


    const distance =

        R * 2 * Math.atan2(
            Math.sqrt(a),
            Math.sqrt(1 - a)
        );


    return Math.round(distance);

}


// ========================================
// ESCAPE HTML
// ========================================

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, character => ({

        "&": "&amp;",

        "<": "&lt;",

        ">": "&gt;",

        '"': "&quot;",

        "'": "&#39;"

    })[character]);

}


// ========================================
// AI RECOMMENDATIONS (backend written by a teammate)
// If the backend is not running, a friendly message is shown instead.
// ========================================

async function getAIRecommendations(type, places) {

    const aiResults = document.getElementById("ai-results");

    if (!aiResults) {
        console.error("Missing #ai-results in HTML");
        return;
    }

    if (type !== "cafe" && type !== "restaurant") {
        aiResults.hidden = true;
        return;
    }

    aiResults.hidden = false;

    if (!places.length) {
        aiResults.textContent = "Nema dostupnih objekata.";
        return;
    }

    aiResults.innerHTML = `
        <h3>AI preporuke</h3>
        <p>AI analizira obližnje objekte...</p>
    `;

    try {

        const response = await fetch(
            "http://localhost:8000/api/recommendations",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    category: type,
                    places: places.slice(0, 10).map(place => ({
                        name: place.name,
                        distance: place.distance,
                        address: place.address
                    }))
                })
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(
                `Backend error ${response.status}: ${errorText}`
            );
        }

        const data = await response.json();

        const heading = document.createElement("h3");
        heading.textContent = "AI preporuke";

        const paragraph = document.createElement("p");
        paragraph.textContent =
            data.recommendations || "AI nije vratio preporuke.";

        aiResults.replaceChildren(heading, paragraph);

    } catch (error) {

        console.error("Gemini connection error:", error);

        aiResults.innerHTML = `
            <h3>AI preporuke</h3>
            <p>AI trenutno nije dostupan. Proverite da li Backend radi.</p>
        `;

    }
}



// ========================================
// START APPLICATION
// ========================================

initMap();