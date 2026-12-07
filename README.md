# Belgrade-Marathon-Companion-
# Belgrade Marathon Companion

**Belgrade Marathon Companion** is a web application designed to help visitors and participants navigate the city during large-scale events, particularly the Belgrade Marathon.

The project provides a simple way to discover nearby cafés, restaurants, public toilets, and waste bins using an interactive map. Its main purpose is to make exploring the city easier and help event attendees quickly find useful facilities around their current location.

## Project Goals

During large public events, visitors may be unfamiliar with the surrounding area and need quick access to essential places and services.

Belgrade Marathon Companion aims to address this by providing:

- An interactive map centred on the user's location.
- Quick searches for nearby cafés and restaurants.
- Search options for public toilets and waste bins.
- Distance information to help users find the closest locations.
- A simple and accessible interface for convenient use during the event.

## Features

### Interactive Map

The application uses **Leaflet** to display an interactive map. Users can explore the map and select a location manually by clicking on it.

The application also attempts to detect the user's current location through the browser's Geolocation API. If location access is unavailable, the map falls back to central Belgrade, and users can select another location manually.

### Nearby Places Search

The application uses **OpenStreetMap data through the Overpass API** to search for nearby locations.

Available search categories include:

- **Cafés** — nearby coffee shops and cafés.
- **Restaurants** — places where visitors can have a meal.
- **Public Toilets** — publicly mapped toilet facilities.
- **Waste Bins** — mapped public waste baskets.

### Search Radius and Results

The search process starts within a radius of **1 kilometre** from the selected location.

If the initial API query returns no results, the application automatically expands the search radius to **20 kilometres**.

The application displays up to **10 nearby results**, ordered by distance from the selected location. Each result can include the place's name, address (when available), distance, and a link to view its position on OpenStreetMap.

### Data Availability Notice

The availability and accuracy of search results depend on the information contributed to OpenStreetMap.

**Public toilets and waste bins may not always appear in search results.** Not every facility is recorded in OpenStreetMap, and some mapped objects may have incomplete information or missing coordinates.

Therefore, the absence of a result does not necessarily mean that the facility does not exist in the area.

## AI Integration and Future Development

AI-powered recommendations were considered as an additional feature that could help users explore nearby cafés and restaurants and make more informed choices.

However, the full AI integration has been postponed to a future stage of development. This allows the current version to focus on its core functionality: location-based search and navigation.

The project structure includes a planned connection to a backend recommendation endpoint. A future version could build on this foundation to provide more contextual recommendations and improve the overall user experience.

## Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Styling and responsive interface |
| JavaScript | Frontend functionality and search logic |
| Leaflet | Interactive map |
| OpenStreetMap | Open geographic data |
| Overpass API | Searching for mapped locations |
| Browser Geolocation API | Detecting the user's location |
| Python / FastAPI | Backend component |

## Getting Started

### Requirements

To run the frontend locally, you need:

- A modern web browser.
- An internet connection.
- A local development server (for example, Visual Studio Code Live Server).

### Running the Frontend

1. Clone or download the project repository.
2. Open the project folder in your code editor.
3. Make sure the frontend files, including `index.html`, `style.css`, and `script.js`, are in the correct locations.
4. Start a local development server.
5. Open the application in your browser.
6. Allow location access when prompted, or click directly on the map to select a location manually.

**Note:** Browser geolocation generally requires a secure context, such as HTTPS or localhost. Opening the application directly through `file://` may prevent location detection from working.

### Backend

The project also includes a backend component developed with Python and FastAPI.

For backend installation, configuration, and startup instructions, please refer to the backend's separate README file.

## External Services and Data Sources

- [OpenStreetMap](https://www.openstreetmap.org/) — geographic data used to identify nearby places.
- [Overpass API](https://overpass-api.de/) — queries OpenStreetMap data based on location and category.
- [Leaflet](https://leafletjs.com/) — open-source JavaScript library for interactive maps.
- [Esri World Street Map](https://www.arcgis.com/) — map tile provider used for the map background.

The application relies on publicly available geographic data and external services. Their availability, response times, and data completeness may affect the search experience.

## Team

### Sofiia Kariagina — Frontend Developer & Project Concept

Main frontend developer and on of the authors of the original project concept. Responsible for the development of the main user interface, interactive map, location-based search functionality, and integration of the frontend components.

### Alexandra Uriupina — Team Leader & Documentation

Team leader, responsible for coordinating the team's work, preparing project documentation, and recording the project presentation video.

### Valerii Madjarov — Backend Developer

Responsible for backend development, logic, API work, and contributed to the initial project discussions and idea development.

### Taisia Svetasheva — Project Team Member

Participated as a member of the project team and contributed to the collaborative project work.

## Project Purpose

Belgrade Marathon Companion was created as a practical solution to a simple problem: finding essential places in an unfamiliar city should not be difficult, especially during a major sporting event.

By combining an interactive map with location-based search, the project aims to make the experience of marathon participants and visitors more convenient, accessible, and comfortable.

---

**Developed as a project for the Belgrade Marathon / Expo 2027 context.**
