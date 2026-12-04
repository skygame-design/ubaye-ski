// Types partagés par toute l'application.

/** Une altitude de référence dans une station (bas ou haut du domaine, vallée…). */
export interface Level {
  id: string;
  label: string;
  /** Altitude en mètres. */
  elevation: number;
}

/**
 * Un secteur du domaine skiable et l'orientation de ses pentes, c'est-à-dire la direction vers
 * laquelle elles descendent, en degrés (0 = pentes face au nord, 90 = face à l'est…).
 */
export interface Sector {
  name: string;
  aspect: number;
}

/**
 * Une webcam : soit une image (dernière vue, ex. Viewsurf), soit un lecteur à intégrer
 * (ex. Skaping, webcam-hd), fourni par le prestataire de la station.
 */
export interface Camera {
  name: string;
  image?: string;
  embed?: string;
}

export interface Webcams {
  /** Page officielle des webcams (lien « voir sur le site »). */
  page: string;
  cameras: Camera[];
}

/** Infos pratiques d'une station (relevées sur les sites officiels, à mettre à jour si besoin). */
export interface StationInfo {
  /** Identifiant du bulletin d'ouverture Lumiplan (bulletin.php?station=…). */
  lumiplan?: string;
  /** Page officielle des ouvertures de pistes et remontées. */
  statusPage?: string;
  tourismOffice?: { phone: string; url: string };
  /** Achat des forfaits. */
  skipass?: string;
}

/** Une station, telle que décrite dans src/data/stations.json. */
export interface Station {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  levels: Level[];
  /** Secteurs et orientations (facultatif) : permet de nommer les secteurs abrités du vent. */
  sectors?: Sector[];
  /** Plan des pistes (facultatif) : image affichée dans l'appli et PDF d'origine s'il existe. */
  pisteMap?: { image: string; pdf?: string };
  /** Logo carré de la station (fichier dans public/), affiché sur Aujourd'hui et Semaine. */
  logo?: string;
  /** Webcams de la station (facultatif) : page officielle et caméras affichées dans l'appli. */
  webcams?: Webcams;
  /** Remarque affichée sous le nom (facultatif) : « Reliée à Pra Loup… ». */
  note?: string;
  /**
   * Couleur de la station (facultatif) : 0 bleu, 1 jaune, 2 turquoise, 3 rouge. Par défaut, sa
   * position dans stations.json ; à fixer pour qu'une station garde sa couleur si la liste change.
   */
  colorIndex?: number;
  /** Infos pratiques et bulletin d'ouverture (facultatif). */
  info?: StationInfo;
  /** Massif du bulletin d'avalanche Météo-France (facultatif) : « ubaye ». */
  avalancheMassif?: string;
}

/**
 * Météo résumée d'une journée, pour une altitude donnée.
 * Une valeur `null` signifie « donnée absente dans la réponse de l'API ».
 */
export interface DayForecast {
  /** Date au format AAAA-MM-JJ (heure de Paris). */
  date: string;
  /** Code météo WMO (0 = ciel clair, 71-75 = neige…). */
  weatherCode: number | null;
  /** Neige fraîche tombée dans la journée (cm). */
  snowfall: number | null;
  /** Précipitations totales (mm). */
  precipitation: number | null;
  /** Part des précipitations tombée en pluie (mm). */
  rain: number | null;
  tempMin: number | null;
  tempMax: number | null;
  /** Vent moyen maximal (km/h). */
  windMax: number | null;
  /** Rafales maximales (km/h). */
  gustMax: number | null;
  /** Direction dominante du vent : d'où il vient, en degrés (0 = nord, 90 = est…). */
  windDirection: number | null;
  /**
   * Neige fraîche prévue par chaque modèle (cm), pour juger de la fiabilité de la prévision :
   * { meteofrance_seamless: 22, ecmwf_ifs025: 30, icon_seamless: 18 }. Absent de l'historique.
   */
  snowfallModels?: Record<string, number | null>;
  /** Durée d'ensoleillement (heures). */
  sunshineHours: number | null;
  // Valeurs suivantes calculées à partir des données horaires, sur les heures de ski (9 h-17 h).
  /** Hauteur de neige au sol (cm), moyenne sur les heures de ski. */
  snowDepth: number | null;
  /** Couverture nuageuse moyenne (%). */
  cloudCover: number | null;
  /** Visibilité minimale (m). */
  visibilityMin: number | null;
  /** Isotherme 0 °C maximal (m). */
  freezingLevelMax: number | null;
  /** Température ressentie la plus froide (°C), vent compris. Absente de l'historique. */
  feelsLikeMin?: number | null;
}

/** Prévisions pour une altitude d'une station. */
/** Valeurs d'une heure (vue « Jour » du comparateur). */
export interface HourForecast {
  /** Date et heure locales au format AAAA-MM-JJTHH:00. */
  time: string;
  temperature: number | null;
  /** Neige tombée pendant l'heure (cm). */
  snowfall: number | null;
  /** Rafales (km/h). */
  gust: number | null;
  /** Couverture nuageuse (%). */
  cloudCover: number | null;
  /** Code météo WMO de l'heure (icône du bandeau « Maintenant »). */
  weatherCode?: number | null;
  /** Température ressentie (°C), vent compris. */
  feelsLike?: number | null;
}

export interface LevelForecast {
  stationId: string;
  levelId: string;
  elevation: number;
  days: DayForecast[];
  /** Détail heure par heure (absent des données d'historique). */
  hours?: HourForecast[];
}

/** Ensemble des prévisions, avec la date du relevé. */
export interface ForecastBundle {
  /** Date de récupération auprès de l'API (ISO 8601). */
  fetchedAt: string;
  forecasts: LevelForecast[];
}
