# Toshkent poygasi

Toshkent City Park uslubidagi shaharda 3D avtopoyga: nitro, drift, tramplinlar, 5 raqib va uchta vaqt rejimi (kunduz, shom, tun). Brauzerda ishlaydi, kompyuter va telefonga moslangan.

![Kunduzgi rejim](docs/kunduz.jpg)
![Tungi rejim](docs/tun.jpg)

## Ishga tushirish

Node.js 20 yoki undan yangi versiya kerak.

```bash
npm install
npm run dev      # ishlab chiqish: http://localhost:5173
npm run build    # tayyor sayt dist/ papkasida
npm run preview  # tayyor saytni tekshirish
```

`dist/` ichidagi fayllarni istalgan statik hostingga qo'ysa bo'ladi. Faylni ikki marta bosib ochish ishlamaydi, sayt server orqali ochilishi kerak.

## Boshqaruv

| Amal | Klaviatura | Telefon |
| --- | --- | --- |
| Gaz | ↑ yoki W | o'zi bosiladi |
| Tormoz | ↓ yoki S | yo'q |
| Burilish | ← → yoki A D | ‹ › |
| Drift | Probel | Drift |
| Nitro | Shift yoki N | Nitro |
| Pauza, qaytadan, ovoz | P, R, M | pauza tugmasi |

Drift va parvoz nitroni to'ldiradi. Nitro bilan urilgan raqib yo'ldan chiqadi.

## Nimani qayerda o'zgartirish mumkin

- `src/config.js`: o'yin nomi, mashina nomlari, ranglari va kuchi, raqiblar, trassa, vaqt rejimlari
- `src/track.js`: haydash fizikasi va do'stga yuboriladigan duel havolasi
- `src/world.js`: shahar, `src/gfx.js`: yorug'lik, `src/fx.js`: effektlar va ovoz
- `src/main.js`: poyga jarayoni, kamera, ekranlar

Mashina, daraxt va bino fayllari `public/assets/` ichida tayyor turibdi. Ularni qayta yasash uchun:

```bash
pip install numpy pillow scipy scikit-image fast-simplification trimesh
python tools/cars.py public/assets/cars
python tools/textures.py public/assets/tex HDRI_PAPKA ASFALT_PAPKA
```

## Mashinalar haqida

Mashinalar O'zbekistonda ko'p uchraydigan modellarga o'xshatib noldan yasalgan. Ishlab chiqaruvchining nomi va belgisi ishlatilmagan, chunki ular uchun ruxsat kerak.

Uchinchi tomon materiallari: [CREDITS.md](CREDITS.md)
