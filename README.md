# Ratna Cafe, Triplicane — concept sample

A sample restaurant website made by [LoopFound](https://www.loopfound.in/) to show prospective restaurant clients. It is a concept site. It was not commissioned by Ratna Cafe.

The current design is a minimal 3D page. The plate and tumbler are cut out of the hero photograph and placed as separate layers over the cream background. The plate mesh is displaced by `assets/hero-sambar-idli-depth.png`, so the idlis rise and the tumbler shifts against the plate as the camera drifts. The earlier photo-led concept remains available at tag `concept-v1` (commit `bdeba55`).

## What the page includes

- 3D hero with a graceful still image if WebGL is unavailable
- Short story
- Menu highlights, without prices
- Gallery of concept visuals
- Location and directions
- Call button using the phone number printed on the cafe website
- WhatsApp left as a marked placeholder, because a WhatsApp number was not verified

## Motion and devices

- `prefers-reduced-motion` renders a still 3D frame
- Smaller screens and low-power devices use a lighter scene
- If WebGL cannot start, the concept photograph is shown instead

## Facts used

Only details that could be checked on public pages:

- Name, 1948 founding, founder Jaggilal Gupta of Mathura, 2002 acquisition by Rajendra Gupta, and Lokesh Gupta taking over in 2012: [ratna.cafe](https://ratna.cafe/)
- Address on Triplicane High Road, Triplicane, Chennai, Tamil Nadu 600005, and phone 044 2848 7181: [ratna.cafe](https://ratna.cafe/)
- Dishes named on the cafe website: sambar idli, podi idli, curd rice, and other plates listed there
- Idli, vada, dosa, filter coffee, jalebi, and rosemilk in published coverage, including [The Hindu, 2014](https://www.thehindu.com/madras375/the-secrets-of-sambar-and-66-years-of-tradition/article6296699.ece) and [The Hindu, 2017](https://www.thehindu.com/life-and-style/food/where-the-sambar-is-superstar/article18434500.ece)

Left out on purpose: prices, awards, reviews, opening hours, and a street number. Hours on third-party listings do not agree, and the cafe website does not publish them.

Gallery pictures and the hero visual are concept images for this sample. They are not photographs of the cafe.

## Run locally

Serve the folder. Opening `index.html` as a file will block the Three.js module.

```bash
python3 -m http.server 8000
```

Then visit `http://127.0.0.1:8000`.
