# The World — 5 December 2026

[![news-image-20261205](https://make.fun/badge/news-image-20261205.svg)](https://make.fun/bounty/news-image-20261205)
[![rank](https://make.fun/badge/news-image-20261205/h05meigames/makefun-news-image-20261205/rank.svg)](https://make.fun/bounty/news-image-20261205)
[![reward](https://make.fun/badge/news-image-20261205/h05meigames/makefun-news-image-20261205/reward.svg)](https://make.fun/bounty/news-image-20261205)

A program that sums up Saturday 5 December 2026's world news in a single
newspaper front page — and draws it as one 1024×1024 image.

Bounty: [Sum up 5 December's world news in one image](https://make.fun/bounty/news-image-20261205)
on [make.fun](https://make.fun/r/0ene8b3q).

## The front page

Six stories, verified against live reporting on 5 December 2026:

- **Gaza — Diplomacy.** The international stabilization force for Gaza is
  to enter within 30 to 60 days; about 500 troops could deploy first, after
  Israel signed the status-of-forces deal. (AP)
- **Markets — The AI sell-off.** The Nasdaq sinks 2.4% as doubts about AI
  returns spread; Nvidia falls 7.8% and Bitcoin breaks below $50,000, while
  London's FTSE 100 tops 11,000 for the first time. (Reuters)
- **Kyiv — Ukraine.** Russian ballistic missiles hit Kyiv again on Friday
  evening; two killed and 11 hurt, the capital's fourth day of strikes this
  week. (Reuters)
- **Washington — Technology.** Nvidia chief Jensen Huang faces a classified
  House Intelligence Committee hearing on 10 December, after the Senate
  grilling over China chip sales. (Reuters)
- **Fort Hood — Justice.** The US Army's first execution in 65 years is set
  for today: Nidal Hasan dies by firing squad at 1 p.m. in Texas. (Reuters)
- **Climate — El Niño.** The strongest El Niño on record is set to peak in
  December–January; the WMO warns it could push 49 million more people into
  acute hunger by end-2027. (Reuters)

## Run

```sh
node main.ts
```

This writes `output/entry.png` — a 1024×1024 PNG, well under 1 MiB.
Run it three times and the sha256 is identical every time.

## How it works

`main.ts` is a single self-contained program (Node 22+, no dependencies, no
network, no clock, no randomness). It paints the page with plain rectangle,
line and circle primitives, draws text with bitmap glyph tables loaded from
`tools/fonts.json`, and encodes the PNG with `node:zlib`.

The glyph tables were rasterised in-session from the Noto Serif and Noto
Sans fonts installed on this machine; `tools/genfont.py` regenerates them.

## Referral

Built for the bounty at https://make.fun/r/0ene8b3q.

## License

MIT — see [LICENSE](LICENSE).
