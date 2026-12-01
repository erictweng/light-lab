# Light Lab

Small light studies, lit by the real sun over Danville, CA. Lighting only: no props or drawn assets. Each study is a live demo, a "how it works" page and a module other sites can import.

Live: https://light-lab-tan.vercel.app · window light: `/studies/room-wall/` · sun: `/studies/sun/` · drop-in layer: `/sunlight/`. Spec: [SPEC.md](SPEC.md).

```bash
npm install
npm run dev        # http://127.0.0.1:4570
npm test           # sun math vs PyEphem, Danville clock, slider behaviour
npm run test:tz    # same tests as a visitor in New York, Tokyo and UTC
npm run build
```
