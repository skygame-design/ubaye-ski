// Écran « Webcams » d'une station, dans l'appli : images (dernière vue) et lecteurs fournis
// par les prestataires des stations (Viewsurf, Skaping, webcam-hd). Adresse : #webcams/<station>.
import type { Station } from '../lib/types';
import { backButton } from './format';

/**
 * `refresh` : nombre ajouté aux adresses des images pour forcer leur rechargement
 * (le bouton « Actualiser les images » le change).
 */
export function renderWebcams(station: Station, refresh: number): string {
  const webcams = station.webcams;
  if (!webcams || webcams.cameras.length === 0) {
    return `${backButton()}<p class="meta">Pas de webcam pour ${station.name}.</p>`;
  }
  const cameras = webcams.cameras
    .map((cam) => {
      const media = cam.image
        ? `<img src="${cam.image}${cam.image.includes('?') ? '&' : '?'}t=${refresh}" alt="Webcam ${cam.name}" loading="lazy" />`
        : `<iframe src="${cam.embed}" title="Webcam ${cam.name}" loading="lazy" allowfullscreen
             referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
      return `
        <figure class="webcam">
          <figcaption>${cam.name}</figcaption>
          <div class="webcam-media">${media}</div>
        </figure>`;
    })
    .join('');
  return `
    ${backButton()}
    <div class="view-head">
      <h2 class="view-title">Webcams – ${station.name}</h2>
      <button type="button" id="webcams-refresh">Actualiser les images</button>
    </div>
    <p class="meta">Images et lecteurs fournis par les webcams officielles de la station.
      <a class="pdf-link" href="${webcams.page}" target="_blank" rel="noopener">Voir sur le site de la station</a></p>
    <div class="webcams">${cameras}</div>`;
}
