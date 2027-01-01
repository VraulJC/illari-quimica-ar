# Illari: laboratorio de química en realidad aumentada

App web para Android que enseña química básica. El laboratorio 3D aparece sobre la imagen de la cámara y los frascos se toman y vierten con la mano. También se puede usar con el dedo, sin cámara.

## Niveles

1. **Ácidos y bases** (secundaria, básico): listo.
2. **Concentraciones** (secundaria, avanzado): pendiente.
3. **Estequiometría** (preuniversitario): pendiente.
4. **Equilibrio ácido-base** (universidad): pendiente.

## Cómo enseña

- **Illa**, una gota de indicador, guía al estudiante y toma el color del vaso.
- Antes de cada experimento se hace una predicción, que no se califica y luego se compara con el resultado.
- Las pistas van de lo general a lo específico y nunca responden por el estudiante.
- Al final hay un reto sobre la escala logarítmica.

## Gestos

- **Tomar:** juntar el pulgar y el índice sobre un frasco.
- **Verter:** llevarlo sobre el vaso e inclinar la mano.
- **Soltar:** abrir la mano.

La imagen de la cámara se procesa en el teléfono.

## Desarrollo

Requiere Node 22.

- `npm install`
- `npm run dev`: servidor local
- `npm test`: pruebas
- `npm run build`: versión final en `dist/`

En un teléfono, la cámara solo funciona si la página se abre con `https`.

## Código

- `src/chemistry.ts`: cálculos de pH y colores del indicador
- `src/level1.ts`: sustancias y reglas del nivel 1
- `src/gestures.ts`: convierte los puntos de la mano en pinza y giro
- `src/hands.ts`: cámara y MediaPipe
- `src/lab.ts`: escena 3D
- `src/illa.ts`: el personaje guía
- `src/main.ts`: interfaz

El modelo `public/models/hand_landmarker.task` es de Google MediaPipe (licencia Apache 2.0). Las skills de `.agents/skills/` conservan la licencia de sus autores.
