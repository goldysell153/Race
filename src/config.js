// O'YIN SOZLAMALARI: nom, mashinalar, trassa va vaqt rejimlari shu yerda.
export const GAME = {
  name: 'Toshkent poygasi', place: 'Tashkent City Park', laps: 2,
  // Do'stga yuboriladigan havola. O'yin o'z domenida ochilsa, avtomatik o'sha domen olinadi.
  shareUrl: 'https://claude.ai/artifact/QKGrHebgogvgV95d4UBGVK',
  // top: m/s, acc: m/s², grip: burilishda ushlash, nitro: kuchi, model: tools/cars.py dagi nom
  cars: [
    { name: 'Karvon',  about: "O'rta sedan",     model: 'karvon',  color: '#e4e6e7', rim: 'silver', spokes: 10, top: 66, acc: 13.5, grip: 30, nitro: 1.0 },
    { name: 'Saroy',   about: 'Shahar sedani',   model: 'saroy',   color: '#8a0d14', rim: 'silver', spokes: 7,  top: 68, acc: 13.2, grip: 29, nitro: 1.0 },
    { name: 'Sulton',  about: 'Biznes sedan',    model: 'sulton',  color: '#08090b', rim: 'dark',   spokes: 5,  top: 72, acc: 14.4, grip: 27, nitro: 1.05 },
    { name: 'Chumoli', about: 'Kichik xetchbek', model: 'chumoli', color: '#0a6f7c', rim: 'silver', spokes: 8,  top: 64, acc: 14.4, grip: 34, nitro: 1.05 },
    { name: 'Damdor',  about: 'Mikroavtobus',    model: 'damdor',  color: '#eceeed', rim: 'silver', spokes: 9,  top: 62, acc: 13.8, grip: 32, nitro: 1.35 },
    { name: 'Burgut',  about: 'Krossover',       model: 'burgut',  color: '#0f2f68', rim: 'dark',   spokes: 5,  top: 69, acc: 14.0, grip: 30, nitro: 1.0 }
  ],
  // Raqib haydovchilar
  rivals: ['Jasur', 'Sardor', 'Malika', 'Otabek', 'Diyor'],
  // Trassa o'qi, metrda [x, z]. Yopiq halqa, park ko'li o'rtada.
  track: {
    width: 18,
    points: [[-200, -290], [40, -282], [270, -296], [425, -246], [480, -110], [408, 6], [262, 44], [206, 142], [262, 262],
             [190, 366], [30, 372], [-90, 296], [-215, 250], [-350, 292], [-472, 220], [-496, 70], [-404, -30], [-436, -150], [-420, -262]],
    ramps: [0.105, 0.965], bottles: 22
  },
  // Vaqt rejimlari. sky: public/assets/tex/sky_*.jpg; el: quyosh balandligi (gradus); turn: osmonni aylantirish
  modes: [
    { id: 'kun',  name: 'Kunduz', el: 38,  turn: -1.7, sun: '#fff0dc', sunI: 4.2, env: 1.0, sky: 1.0,  fog: 0.00100, lit: 0.0,  lamps: 0,   head: 0.12, exposure: 0.95, bloom: 0.25 },
    { id: 'shom', name: 'Shom',   el: 11,  turn: 0.2, sun: '#ff9550', sunI: 4.4, env: 0.62, sky: 0.55,  fog: 0.00125, lit: 0.32, lamps: 0.5, head: 0.55, exposure: 0.82, bloom: 0.55 },
    { id: 'tun',  name: 'Tun',    el: 48,  turn: 0,   sun: '#8fb0ff', sunI: 0.16, env: 1.5, sky: 1.1,  fog: 0.00120, lit: 0.55, lamps: 1.0, head: 1.0,  exposure: 1.05, bloom: 0.75 }
  ]
};
