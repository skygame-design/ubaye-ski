import { describe, expect, it } from 'vitest';
import {
  alertKey,
  findBluebirdAlerts,
  findPowderAlerts,
  notificationId,
  notificationText,
  planNotifications,
  spotText,
  timingText,
  type PowderAlert,
} from './alerts';
import type { StationSummary } from './summary';
import type { DayForecast } from './types';

function forecast(date: string, snowfall: number | null): DayForecast {
  return {
    date,
    weatherCode: 73,
    snowfall,
    precipitation: 0,
    rain: 0,
    tempMin: -8,
    tempMax: -3,
    windMax: 10,
    gustMax: 20,
    windDirection: 270,
    sunshineHours: 2,
    snowDepth: 100,
    cloudCover: 80,
    visibilityMin: 5000,
    freezingLevelMax: 1000,
  };
}

/** Station fictive : neige fraîche par jour pour le bas et le haut du domaine. */
function station(name: string, low: (number | null)[], high: (number | null)[]): StationSummary {
  const dates = ['2027-03-01', '2027-03-02', '2027-03-03'];
  const level = (id: string, label: string) => ({ id, label, elevation: 2000 });
  return {
    station: { id: name, name, latitude: 44, longitude: 6, levels: [] },
    colorIndex: 0,
    days: dates.map((date, i) => ({
      date,
      score: 50,
      levels: [
        { level: level('low', 'Bas'), day: forecast(date, low[i]), score: null as never },
        { level: level('high', 'Haut'), day: forecast(date, high[i]), score: null as never },
      ],
    })),
  };
}

const summaries = [
  station('Pra Loup', [5, 18, 0], [8, 32, 0]),
  station('Le Sauze', [0, 25, null], [0, 28, 21]),
];

describe('findPowderAlerts', () => {
  it('repère les jours où la chute atteint le seuil, endroits triés', () => {
    const alerts = findPowderAlerts(summaries, 20);
    expect(alerts.map((a) => a.date)).toEqual(['2027-03-02', '2027-03-03']);
    expect(alerts[0].spots.map((s) => `${s.stationName} ${s.levelLabel} ${s.snowfall}`)).toEqual([
      'Pra Loup Haut 32',
      'Le Sauze Haut 28',
      'Le Sauze Bas 25',
    ]);
  });

  it('dépend du seuil choisi', () => {
    expect(findPowderAlerts(summaries, 40)).toEqual([]);
    expect(findPowderAlerts(summaries, 5).map((a) => a.date)).toEqual([
      '2027-03-01',
      '2027-03-02',
      '2027-03-03',
    ]);
  });
});

describe('accord des modèles', () => {
  /** Station dont la journée du 2 mars a 30 cm, avec des modèles d'accord ou non. */
  function withModels(models: Record<string, number | null>) {
    const summary = station('Pra Loup', [0, 0, 0], [0, 30, 0]);
    summary.days[1].levels[1].day.snowfallModels = models;
    return [summary];
  }
  const agree = { meteofrance_seamless: 28, ecmwf_ifs025: 31, icon_seamless: 27 };
  const disagree = { meteofrance_seamless: 5, ecmwf_ifs025: 30, icon_seamless: 10 };

  it('indique l’accord des modèles dans le texte', () => {
    const [alert] = findPowderAlerts(withModels(agree), 20);
    expect(notificationText(alert).body).toBe('Pra Loup (Haut) : 30 cm (modèles d’accord)');
  });

  it('option « seulement si les modèles sont d’accord »', () => {
    expect(findPowderAlerts(withModels(disagree), 20, true)).toEqual([]);
    expect(findPowderAlerts(withModels(disagree), 20, false)).toHaveLength(1);
    expect(findPowderAlerts(withModels(agree), 20, true)).toHaveLength(1);
  });
});

describe('textes des notifications', () => {
  it('titre avec la date, et au plus 3 endroits', () => {
    const [alert] = findPowderAlerts(summaries, 20);
    const text = notificationText(alert);
    expect(text.title).toBe('❄️ Poudreuse annoncée mardi 2 mars');
    expect(text.body).toBe(
      'Pra Loup (Haut) : 32 cm · Le Sauze (Haut) : 28 cm · Le Sauze (Bas) : 25 cm',
    );
    expect(notificationId('2027-03-02')).toBe(20270302);
  });
});

describe('planNotifications', () => {
  const alert = (date: string): PowderAlert => ({
    date,
    spots: [{ stationName: 'Pra Loup', levelLabel: 'Haut', snowfall: 30, agreement: null }],
  });
  const now = new Date('2027-02-27T10:00:00');

  it('programme la veille à 18 h', () => {
    const { toSchedule, planned } = planNotifications([alert('2027-03-02')], {}, now);
    expect(toSchedule).toHaveLength(1);
    expect(toSchedule[0].at.getTime()).toBe(new Date('2027-03-01T18:00:00').getTime());
    expect(planned['2027-03-02']).toBe(toSchedule[0].at.toISOString());
  });

  it('respecte le moment choisi (jours avant, heure)', () => {
    const at = (daysBefore: number, hour: number) =>
      planNotifications([alert('2027-03-04')], {}, now, { daysBefore, hour }).toSchedule[0].at;
    expect(at(2, 7).getTime()).toBe(new Date('2027-03-02T07:00:00').getTime());
    expect(at(0, 7).getTime()).toBe(new Date('2027-03-04T07:00:00').getTime());
    expect(at(3, 20).getTime()).toBe(new Date('2027-03-01T20:00:00').getTime());
  });

  it('décrit le moment choisi', () => {
    expect(timingText({ daysBefore: 0, hour: 7 })).toBe('le jour même à 7 h');
    expect(timingText({ daysBefore: 1, hour: 18 })).toBe('la veille à 18 h');
    expect(timingText({ daysBefore: 3, hour: 20 })).toBe('3 jours avant à 20 h');
  });

  it('prévient tout de suite si 18 h la veille est déjà passé', () => {
    const { toSchedule } = planNotifications([alert('2027-02-27')], {}, now);
    expect(toSchedule[0].at.getTime()).toBe(now.getTime() + 5000);
  });

  it('ne renvoie jamais une notification déjà partie', () => {
    const planned = { '2027-02-28': '2027-02-27T09:00:00.000Z' };
    const result = planNotifications([alert('2027-02-28')], planned, now);
    expect(result.toSchedule).toEqual([]);
    expect(result.planned).toEqual(planned);
  });

  it('reprogramme une notification à venir (prévision mise à jour)', () => {
    const planned = { '2027-03-02': new Date('2027-03-01T18:00:00').toISOString() };
    const result = planNotifications([alert('2027-03-02')], planned, now);
    expect(result.toSchedule.map((n) => n.id)).toEqual([20270302]);
  });

  it('annule une notification à venir dont l’alerte a disparu', () => {
    const planned = { '2027-03-02': new Date('2027-03-01T18:00:00').toISOString() };
    const result = planNotifications([], planned, now);
    expect(result.toCancel).toEqual([20270302]);
    expect(result.planned).toEqual({});
  });

  it('oublie les notifications parties depuis plus d’une semaine', () => {
    const planned = { '2027-02-01': '2027-01-31T17:00:00.000Z' };
    expect(planNotifications([], planned, now).planned).toEqual({});
  });
});

/** Une altitude pour un jour, avec la veille : neige la veille, soleil, neige et rafales du jour. */
function bluebirdSummary(
  fallen: number,
  sun: number,
  snowToday = 0,
  gust = 20,
  date = '2027-03-02',
): StationSummary {
  const day = { ...forecast(date, snowToday), sunshineHours: sun, gustMax: gust };
  return {
    station: { id: 'pra-loup', name: 'Pra Loup', latitude: 44, longitude: 6, levels: [] },
    colorIndex: 0,
    days: [
      {
        date,
        score: 80,
        levels: [
          {
            level: { id: 'high', label: 'Haut du domaine', elevation: 2500 },
            day,
            score: null as never,
            previousDay: forecast('2027-03-01', fallen),
          },
        ],
      },
    ],
  };
}

describe('findBluebirdAlerts (grand beau après la neige)', () => {
  it('soleil le lendemain d’une chute qui atteint le seuil', () => {
    const [alert] = findBluebirdAlerts([bluebirdSummary(25, 7.5)], 20);
    expect(alert.kind).toBe('bluebird');
    expect(alert.date).toBe('2027-03-02');
    expect(spotText(alert.spots[0])).toBe(
      'Pra Loup (Haut du domaine) : 25 cm la veille, 8 h de soleil',
    );
  });

  it('pas d’alerte sans assez de neige la veille, sans soleil, s’il neige encore ou s’il y a du vent', () => {
    expect(findBluebirdAlerts([bluebirdSummary(10, 8)], 20)).toEqual([]);
    expect(findBluebirdAlerts([bluebirdSummary(25, 3)], 20)).toEqual([]);
    expect(findBluebirdAlerts([bluebirdSummary(25, 8, 5)], 20)).toEqual([]);
    expect(findBluebirdAlerts([bluebirdSummary(25, 8, 0, 70)], 20)).toEqual([]);
  });

  it('notification distincte de celle de la poudreuse du même jour', () => {
    const [bluebird] = findBluebirdAlerts([bluebirdSummary(25, 8)], 20);
    expect(notificationId(alertKey(bluebird))).toBe(1_020_270_302);
    expect(notificationId('2027-03-02')).toBe(20_270_302);
    expect(notificationText(bluebird).title).toBe('☀️ Grand beau après la neige mardi 2 mars');
    const powder: PowderAlert = { date: '2027-03-02', kind: 'powder', spots: [] };
    const plan = planNotifications([powder, bluebird], {}, new Date('2027-02-25T10:00:00'));
    expect(Object.keys(plan.planned).sort()).toEqual(['2027-03-02', 'bluebird:2027-03-02']);
    expect(new Set(plan.toSchedule.map((n) => n.id)).size).toBe(2);
  });
});
