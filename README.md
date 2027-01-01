# Illari: laboratorio de química en realidad aumentada

App web para Android que enseña química básica. El laboratorio 3D aparece sobre la imagen de la cámara y los frascos se toman y vierten con la mano. También se puede usar con el dedo, sin cámara.

## Niveles

1. **Materiales de laboratorio**: listo. Se ordenan 12 materiales llevándolos a su nombre. En básico se corrige en el momento; en avanzado los errores quedan puestos hasta entregar. Se pide un nombre o pseudónimo al empezar y al final se envía o descarga un reporte en PDF con los aciertos y errores. Se puede finalizar antes de completarla.
2. **Separación de mezclas**: listo. En básico son tres separaciones cortas: arena y sal, agua salada, caliza y arena. En avanzado se separa una mezcla de sal, caliza y arena, y los errores alteran las masas. Se vierte, agita y calienta a mano, y los productos se guardan en un estante.
3. **Ácidos y bases** (secundaria, básico): listo.
4. **Concentraciones** (secundaria, avanzado): pendiente.
5. **Estequiometría** (preuniversitario): pendiente.
6. **Equilibrio ácido-base** (universidad): pendiente.

## Cómo enseña

- Antes de cada experimento se hace una predicción, que no se califica y luego se compara con el resultado.
- Las pistas van de lo general a lo específico y nunca responden por el estudiante.
- Al final hay una pregunta sobre la escala logarítmica.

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
- `src/level1.ts`: sustancias y reglas de Ácidos y bases
- `src/materials.ts`: materiales y reglas de Materiales de laboratorio
- `src/gestures.ts`: convierte los puntos de la mano en pinza y giro
- `src/hands.ts`: cámara y MediaPipe
- `src/mixture.ts`: procedimiento, masas y cálculos de la separación
- `src/basics.ts`: las separaciones cortas del nivel básico
- `src/mixture-talk.ts`: textos de esa práctica
- `src/mixlab.ts`: escena de la separación
- `src/report.ts`: reportes en PDF, creados en el propio dispositivo
- `src/sheet.ts`: diseño de la hoja del reporte
- `src/stage.ts`: cámara 3D y encuadre comunes a las escenas
- `src/lab.ts`: escena de Ácidos y bases
- `src/storeroom.ts`: escena de los dos estantes
- `src/equipment.ts`: materiales de laboratorio en 3D
- `src/glassware.ts`: vidrio, líquidos, frascos y luz
- `src/demo.ts`: vaso interactivo de la portada
- `src/main.ts`: interfaz

El modelo `public/models/hand_landmarker.task` es de Google MediaPipe (licencia Apache 2.0). Las skills de `.agents/skills/` conservan la licencia de sus autores.
