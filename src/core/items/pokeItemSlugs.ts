/**
 * Fuente única del slug inglés de los sprites de objeto. Se usa como reserva
 * cuando una definición de `items.json` no trae `apiId`. No es una llamada a la
 * API: solo alimenta la URL directa del repositorio de sprites.
 */
export const POKE_ITEM_SLUGS: Readonly<Record<string, string>> = Object.freeze({
  '1': 'hp-up',
  '2': 'protein',
  '3': 'carbos',
  '4': 'pp-up',
  '5': 'choice-scarf',
  '6': 'choice-band',
});
