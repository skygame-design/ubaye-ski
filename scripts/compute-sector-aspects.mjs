// Calcule l'orientation (exposition) des secteurs de chaque station à partir des données IGN,
// puis l'enregistre dans src/data/stations.json (champ « sectors »).
//
// Méthode :
// 1. API Carto IGN, module wfs-geoportail : les remontées mécaniques de la BD TOPO
//    (couche BDTOPO_V3:transport_par_cable), avec leur nom et leur tracé.
// 2. API Altimétrie IGN (Géoplateforme) : l'altitude autour de 5 points de chaque remontée.
//    En chaque point, la pente est calculée avec 4 altitudes voisines (est, ouest, nord, sud) :
//    la direction de descente donne l'exposition. La moyenne (pondérée par la pente) sur les
//    remontées du secteur donne l'exposition du secteur.
//
// À relancer seulement si les secteurs changent :
//   node scripts/compute-sector-aspects.mjs
// (dans une session Claude Code, ajouter NODE_USE_ENV_PROXY=1 devant la commande).
import { readFileSync, writeFileSync } from 'node:fs';

const STATIONS_FILE = 'src/data/stations.json';
const APICARTO = 'https://apicarto.ign.fr/api/wfs-geoportail/search';
const ALTIMETRY = 'https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json';

/** Secteurs (noms tirés des plans des pistes) et remontées IGN qui les desservent. */
const SECTORS = {
  'pra-loup': {
    bbox: [6.55, 44.33, 6.66, 44.39],
    sectors: {
      Molanès: ['Télécabine de Molanès'],
      'La Clappe – Dalle en Pente': ['Télésiège de la Clappe', 'Téléski de Bélière', 'Téléski du Stade'],
      Costebelle: [
        'Télécabine de Coste Belle',
        'Téléski de Costebelle',
        'Téléski du Courtil I',
        'Téléski du Courtil II',
        'Téléski de Sestrière',
      ],
      Péguiéou: ['Télésiège du Péguiéou'],
      'Le Lac – Bergeries': ['Téléski du Lac I', 'Téléski du Lac II', 'Télésiège des Bergeries'],
      Gimette: ['Téléski de Gimette'],
      'Agneliers – Quartiers': ['Télésiège des Agneliers', 'Télésiège des Quartiers'],
    },
  },
  'le-sauze': {
    bbox: [6.65, 44.33, 6.75, 44.39],
    sectors: {
      'Sauze 1400': [
        'Télésiège de Super Sauze',
        'Téléski de Pré Guérin',
        'Téléski de Bologne',
        'Téléski des Clots',
      ],
      'Le Brec – Côte 2200': ['Télésiège du Brec', 'Téléski du Brec II'],
      'Grands Vallons': ['Téléski des Grands Vallons', 'Téléski du Grand Quartier'],
      'La Rente – Col de Fours': [
        'Téléski de la Rente',
        'Télésiège du Col de Fours',
        'Téléski du Col de Fours',
        'Téléski des Amoureux',
      ],
      "L'Alp": ["Télésiège de l'Alp", 'Téléski du Dôme', 'Téléski des Bergères'],
    },
  },
  // Val d'Allos – La Foux (Espace Lumière, relié à Pra Loup) : plan des pistes d'octobre 2025.
  'la-foux': {
    bbox: [6.5, 44.26, 6.63, 44.345],
    sectors: {
      'Observatoire – La Chaup': ["Télésiège de l'Observatoire", 'Télésiège de la Chaup'],
      'Plateau – Aiguille': [
        "Télésiège de l'Aiguille",
        "Télésiège du Pont de l'Abrau",
        'Téléski des Plaines',
      ],
      'Marin Pascal – Tardée': ['Télésiège Marin Pascal', 'Téléski de la Tardée'],
      'Vescal – Signal': [
        'Télésiège de Vescal',
        'Téléski de la Crous I',
        'Téléski de la Crous II',
        'Téléski du Signal',
      ],
      'Pouret – Ubaguets': ['Télésiège du Pouret', 'Télésiège des Ubaguets'],
    },
  },
};

/** Écart (en degrés) correspondant à ~40 m, pour mesurer la pente autour d'un point. */
const STEP_LAT = 40 / 111320;
const stepLon = (lat) => 40 / (111320 * Math.cos((lat * Math.PI) / 180));

const toDeg = (rad) => (rad * 180) / Math.PI;
const toRad = (deg) => (deg * Math.PI) / 180;

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status} pour ${url}`);
  return response.json();
}

/** Remontées mécaniques IGN dans un rectangle [ouest, sud, est, nord]. */
async function fetchLifts([w, s, e, n]) {
  const geom = { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] };
  const params = new URLSearchParams({
    source: 'BDTOPO_V3:transport_par_cable',
    geom: JSON.stringify(geom),
  });
  const data = await fetchJson(`${APICARTO}?${params}`);
  return new Map(data.features.map((f) => [f.properties.toponyme, f.geometry.coordinates]));
}

/** Altitudes IGN (RGE ALTI) d'une liste de points [lon, lat], par paquets de 100. */
async function fetchElevations(points) {
  const result = [];
  for (let i = 0; i < points.length; i += 100) {
    const chunk = points.slice(i, i + 100);
    const params = new URLSearchParams({
      lon: chunk.map((p) => p[0].toFixed(6)).join('|'),
      lat: chunk.map((p) => p[1].toFixed(6)).join('|'),
      resource: 'ign_rge_alti_wld',
      zonly: 'true',
    });
    const data = await fetchJson(`${ALTIMETRY}?${params}`);
    result.push(...data.elevations);
  }
  return result;
}

/** Point situé à la fraction `t` (0 à 1) de la longueur d'une ligne. */
function pointAlong(line, t) {
  const segments = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], p[1] - line[i][1]));
  let target = segments.reduce((a, b) => a + b, 0) * t;
  for (let i = 0; i < segments.length; i++) {
    if (target <= segments[i]) {
      const r = segments[i] === 0 ? 0 : target / segments[i];
      return [line[i][0] + r * (line[i + 1][0] - line[i][0]), line[i][1] + r * (line[i + 1][1] - line[i][1])];
    }
    target -= segments[i];
  }
  return line[line.length - 1];
}

/** Moyenne de directions (en degrés), pondérée. */
function circularMean(items) {
  const x = items.reduce((sum, { angle, weight }) => sum + weight * Math.sin(toRad(angle)), 0);
  const y = items.reduce((sum, { angle, weight }) => sum + weight * Math.cos(toRad(angle)), 0);
  return (toDeg(Math.atan2(x, y)) + 360) % 360;
}

const stations = JSON.parse(readFileSync(STATIONS_FILE, 'utf8'));

for (const station of stations) {
  const config = SECTORS[station.id];
  if (!config) continue;
  console.log(`\n${station.name}`);
  const lifts = await fetchLifts(config.bbox);
  const sectors = [];

  for (const [sectorName, liftNames] of Object.entries(config.sectors)) {
    const samples = [];
    for (const liftName of liftNames) {
      const line = lifts.get(liftName);
      if (!line) throw new Error(`Remontée introuvable dans la BD TOPO : ${liftName}`);
      // 5 points le long de la remontée, chacun entouré de 4 voisins.
      for (const t of [0.15, 0.3, 0.5, 0.7, 0.85]) {
        const [lon, lat] = pointAlong(line, t);
        const dLon = stepLon(lat);
        samples.push([
          [lon + dLon, lat],
          [lon - dLon, lat],
          [lon, lat + STEP_LAT],
          [lon, lat - STEP_LAT],
        ]);
      }
    }
    const elevations = await fetchElevations(samples.flat());
    const aspects = samples.map((_, i) => {
      const [east, west, north, south] = elevations.slice(i * 4, i * 4 + 4);
      const dzdx = (east - west) / 80; // pente vers l'est (m par m)
      const dzdy = (north - south) / 80; // pente vers le nord
      // La pente descend à l'opposé du gradient : exposition = direction de (-dzdx, -dzdy).
      return { angle: (toDeg(Math.atan2(-dzdx, -dzdy)) + 360) % 360, weight: Math.hypot(dzdx, dzdy) };
    });
    const aspect = Math.round(circularMean(aspects));
    const slope = Math.round(toDeg(Math.atan(aspects.reduce((s, a) => s + a.weight, 0) / aspects.length)));
    console.log(`  ${sectorName.padEnd(28)} exposition ${String(aspect).padStart(3)}°  (pente moyenne ${slope}°, ${aspects.length} points)`);
    sectors.push({ name: sectorName, aspect });
  }
  station.sectors = sectors;
}

writeFileSync(STATIONS_FILE, `${JSON.stringify(stations, null, 2)}\n`);
console.log(`\n${STATIONS_FILE} mis à jour.`);
