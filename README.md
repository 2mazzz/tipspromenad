# Tipspromenad (lokal webbapp)

Digital tipspromenad som du hostar pa din egen dator. Spelare ansluter pa samma Wi-Fi via mobilens webblasare.

## Funktioner

- Namninloggning for varje spelare
- Svara pa fragor med `1`, `X`, `2`
- Autospar av svar till servern
- Ateruppta med sparad token i webblasaren (localStorage)
- Leaderboard med ranking

## Start

```bash
npm install
npm start
```

Servern startar pa `http://0.0.0.0:3000`.

## Oppna fran mobil

1. Ta reda pa datorns lokala IP, t.ex. med:

```bash
hostname -I
```

2. Mobilen oppnar:

```text
http://DIN_IP:3000
```

Exempel: `http://192.168.1.42:3000`

## Svarsmall (for poang)

Filen `src/questions.js` innehaller `correctOption` per fraga.
Satt varje till `"1"`, `"x"` eller `"2"` for att aktivera riktig poangrakning.

## Tester

```bash
npm test
```
