import '@front/styles/font.css';
import '@tools/editor/editor.css';
import normalTemplateJson from '@content/rooms/normal-01.json';
import { effectiveAllowed, refreshDoorBlocks } from '@back/core/rooms/doorSlots';
import type { FloorIndex } from '@back/core/dungeon/types';
import { doorCellForSize } from '@back/core/rooms/RoomView';
import type {
  DoorDirection,
  RoomBiome,
  RoomShape,
  RoomTemplate,
  RoomType,
} from '@back/core/rooms/types';
import { isLCutoutCell, roomShapeSpec } from '@back/core/rooms/roomShapes';
import {
  applyShape,
  EDITOR_LAYERS,
  FLOOR_COUNT,
  ROOM_BIOMES,
  ROOM_SHAPES,
  ROOM_TYPES,
  cellKey,
  clearSelection,
  createBlankRoomTemplate,
  createEditorState,
  eraseCell,
  exportTemplate,
  importTemplate,
  mirrorSelection,
  paintCell,
  redo,
  safeRoomFileName,
  selectRect,
  toggleDoor,
  toggleSelected,
  undo,
  validateCurrent,
  type EditorState,
  type EditorTool,
} from '@tools/editor/editorState';
import { savePlaytestTemplate } from '@front/playtest/playtestRoom';

const CELL_SIZE = 20;
const starter = normalTemplateJson as unknown as RoomTemplate;

/** Abre el editor con una identidad nueva para no pisar `normal-01.json` al guardar. */
function freshRoomId(): string {
  return `sala-${Date.now().toString(36)}`;
}

const app = document.querySelector<HTMLDivElement>('#editor-app');
if (!app) {
  throw new Error('Falta #editor-app');
}

app.innerHTML = `
  <header class="editor-header">
    <h1>EDITOR DE SALAS · POKEISAAC</h1>
    <a href="/index.html">← Volver al juego</a>
  </header>
  <div class="editor-layout">
    <section class="panel" id="meta-panel">
      <h2>PLANTILLA</h2>
      <div class="field"><label for="meta-id">ID</label><input id="meta-id" type="text" /></div>
      <div class="field"><label for="meta-type">Tipo</label><select id="meta-type"></select></div>
      <div class="field"><label for="meta-shape">Forma de la sala</label><select id="meta-shape"></select></div>
      <div class="hint" id="shape-hint"></div>
      <div class="field"><label for="meta-biome">Bioma</label><select id="meta-biome"></select></div>
      <div class="row">
        <div class="field"><label for="meta-floor">Piso</label><input id="meta-floor" type="number" min="1" max="${FLOOR_COUNT}" /></div>
        <div class="field"><label for="meta-weight">Peso</label><input id="meta-weight" type="number" min="1" /></div>
      </div>
      <label class="checkbox-field"><input id="meta-lock" type="checkbox" /> Cerrar puertas al entrar</label>
      <div class="field"><label for="meta-charges">Cargas del activo (0 = automático)</label><input id="meta-charges" type="number" min="0" /></div>
      <div class="field"><label for="door-direction">Puerta · borde</label><select id="door-direction"></select></div>
      <div class="row">
        <div class="field"><label for="door-index">Índice</label><input id="door-index" type="number" min="0" /></div>
        <div class="field"><label>&nbsp;</label><button id="btn-door" type="button">Alternar puerta</button></div>
      </div>
      <div class="toolbar">
        <button id="btn-new" type="button" class="danger">Nueva sala</button>
        <button id="btn-import-file" type="button">Importar JSON</button>
        <input id="file-import" type="file" accept="application/json,.json" hidden />
      </div>
      <button id="btn-playtest" type="button">▶ Playtest</button>
    </section>

    <section class="panel">
      <h2>LIENZO</h2>
      <div class="toolbar" id="tools"></div>
      <div class="toolbar">
        <button id="btn-undo" type="button">↶ Deshacer</button>
        <button id="btn-redo" type="button">↷ Rehacer</button>
        <button id="btn-mirror-h" type="button">↔ Espejo H</button>
        <button id="btn-mirror-v" type="button">↕ Espejo V</button>
        <button id="btn-clear-selection" type="button">Limpiar selección</button>
      </div>
      <div class="palette" id="palette"></div>
      <div class="canvas-wrap"><canvas id="room-canvas"></canvas></div>
      <div class="hint" id="selection-info"></div>
      <div id="status"></div>
    </section>

    <section class="panel">
      <h2>VALIDACIÓN</h2>
      <ul id="validation-list"></ul>
      <div id="validation-summary"></div>
      <h2 style="margin-top: 16px;">EXPORTAR</h2>
      <div class="field"><label for="filename">Archivo</label><input id="filename" type="text" /></div>
      <div class="toolbar">
        <button id="btn-save" type="button">Guardar en content/rooms</button>
        <button id="btn-download" type="button">Descargar</button>
      </div>
      <textarea id="json-output" spellcheck="false"></textarea>
      <button id="btn-apply-json" type="button">Aplicar JSON editado</button>
      <div class="hint">Doble clic en el marco = alternar puerta · roca delante la cierra · doble clic sobre ella la fuerza · Atajos: B pincel · E borrador · S selección · H/V espejo · Ctrl+Z deshacer · Ctrl+Y rehacer</div>
    </section>
  </div>
`;

function element<T extends HTMLElement>(selector: string): T {
  const found = app!.querySelector<T>(selector);
  if (!found) {
    throw new Error(`Falta el elemento ${selector}`);
  }
  return found;
}

function optionList<T extends string>(values: readonly T[]): string {
  return values.map((value) => `<option value="${value}">${value}</option>`).join('');
}

function shapeOptionList(): string {
  return ROOM_SHAPES.map(({ id, label }) => `<option value="${id}">${label}</option>`).join('');
}

const metaType = element<HTMLSelectElement>('#meta-type');
const metaShape = element<HTMLSelectElement>('#meta-shape');
const metaBiome = element<HTMLSelectElement>('#meta-biome');
const doorDirection = element<HTMLSelectElement>('#door-direction');
metaType.innerHTML = optionList(ROOM_TYPES);
metaShape.innerHTML = shapeOptionList();
metaBiome.innerHTML = optionList(ROOM_BIOMES);
doorDirection.innerHTML = optionList<DoorDirection>(['up', 'down', 'left', 'right']);

const canvas = element<HTMLCanvasElement>('#room-canvas');
const contextOrNull = canvas.getContext('2d');
if (!contextOrNull) {
  throw new Error('No se pudo crear el contexto 2D');
}
const context: CanvasRenderingContext2D = contextOrNull;

const initialTemplate: RoomTemplate = { ...structuredClone(starter), id: freshRoomId() };
let state: EditorState = createEditorState(initialTemplate);
let sourceFileName = safeRoomFileName(initialTemplate.id);
let autoFileName = true;
let painting = false;
let dragStart: { x: number; y: number } | null = null;
let lastPainted = '';

function setStatus(message: string): void {
  element('#status').textContent = message;
}

function syncForm(): void {
  const template = state.template;
  element<HTMLInputElement>('#meta-id').value = template.id;
  metaType.value = template.type;
  metaShape.value = template.shape;
  metaBiome.value = template.biome;
  element<HTMLInputElement>('#meta-floor').value = String(template.floor);
  element<HTMLInputElement>('#meta-weight').value = String(template.weight);
  const shape = roomShapeSpec(template.shape);
  element('#shape-hint').textContent =
    template.shape === 'L'
      ? `Tamaño fijo ${shape.size.width} x ${shape.size.height} · 3 casillas en el mapa · el cuadrante recortado queda libre para sala normal o secreta · +2 cargas`
      : `Tamaño fijo ${shape.size.width} x ${shape.size.height} · el grid se regenera al cambiar de forma`;
  element<HTMLInputElement>('#meta-lock').checked = template.lockDoors ?? true;
  element<HTMLInputElement>('#meta-charges').value = String(template.activeCharges ?? 0);
  element<HTMLInputElement>('#filename').value = sourceFileName;
  element<HTMLInputElement>('#door-index').value = String(
    template.doors[doorDirection.value as DoorDirection][0]?.index ?? 0,
  );
}

function apply(next: EditorState, syncMeta = false): void {
  state = {
    ...next,
    template: refreshDoorBlocks(structuredClone(next.template)),
  };
  if (syncMeta) {
    syncForm();
  }
  drawCanvas();
  renderValidation();
  renderJson();
  renderSelection();
  renderButtons();
}

function drawCanvas(): void {
  const { width, height } = state.template.size;
  canvas.width = width * CELL_SIZE;
  canvas.height = height * CELL_SIZE;
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;

  const selected = new Set(state.selection);
  context.clearRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const isWall = state.template.grid[y]?.[x] === '#';
      const isCutout = isLCutoutCell(state.template.shape, x, y, state.template.size);
      context.fillStyle = isCutout
        ? '#101820'
        : isWall
          ? '#1b2733'
          : (x + y) % 2 === 0
            ? '#405b3c'
            : '#375135';
      context.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      if (isCutout) {
        context.strokeStyle = '#3a4c63';
        context.beginPath();
        context.moveTo(x * CELL_SIZE, y * CELL_SIZE + CELL_SIZE);
        context.lineTo(x * CELL_SIZE + CELL_SIZE, y * CELL_SIZE);
        context.stroke();
      }
      if (selected.has(cellKey(x, y))) {
        context.fillStyle = 'rgba(120, 200, 255, 0.3)';
        context.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
      context.strokeStyle = '#26343f';
      context.lineWidth = 1;
      context.strokeRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
    }
  }

  context.font = '13px Upheaval, monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const rewardGlyphs: Record<string, { color: string; text: string }> = {
    heart: { color: '#e05260', text: '♥' },
    soulHeart: { color: '#6fb7ff', text: '♥' },
    coin: { color: '#ffd75e', text: 'o' },
    bomb: { color: '#9aa5b1', text: 'b' },
    key: { color: '#c084fc', text: 'k' },
    chest: { color: '#ff9f43', text: '▣' },
    card: { color: '#8be9fd', text: '▤' },
  };
  for (const entity of state.template.entities) {
    const cx = entity.x * CELL_SIZE + CELL_SIZE / 2;
    const cy = entity.y * CELL_SIZE + CELL_SIZE / 2;
    const glyph: Record<string, { color: string; text: string }> = {
      rock: { color: '#c9c2b4', text: '●' },
      pit: { color: '#050608', text: '○' },
      tallGrass: { color: '#8fc63f', text: '❦' },
      enemy: { color: '#ff7c85', text: 'E' },
      boss: { color: '#ff4f68', text: 'B' },
      trap: { color: '#ffb347', text: 'T' },
      reward: { color: '#ffe066', text: 'R' },
      bombReward: { color: '#ff9f43', text: 'C' },
      itemPedestal: { color: '#8be9fd', text: 'A' },
      activeItem: { color: '#8be9fd', text: 'A' },
      playerSpawn: { color: '#7fe0a3', text: 'P' },
      decoration: { color: '#8098a8', text: '·' },
    };
    let style: { color: string; text: string };
    if (entity.kind === 'random' && entity.type === 'reward') {
      style = { color: '#f5d0fe', text: '¿' };
    } else if (entity.kind === 'random' && entity.type === 'enemy') {
      style = { color: '#e879f9', text: '?' };
    } else if (entity.type === 'reward' && entity.kind === 'fixed') {
      style = rewardGlyphs[entity.variant] ?? { color: '#ffe066', text: 'R' };
    } else {
      style = glyph[entity.type] ?? { color: '#ffffff', text: '!' };
    }
    context.fillStyle = style.color;
    context.fillText(style.text, cx, cy);
  }

  const directions: DoorDirection[] = ['up', 'down', 'left', 'right'];
  for (const direction of directions) {
    for (const slot of state.template.doors[direction]) {
      const size = 8;
      const cell = doorCellForSize(direction, slot, state.template.size);
      let x = cell.x * CELL_SIZE + (CELL_SIZE - size) / 2;
      let y = cell.y * CELL_SIZE + (CELL_SIZE - size) / 2;
      if (direction === 'up') {
        y = 0;
      } else if (direction === 'down') {
        y = cell.y * CELL_SIZE + CELL_SIZE - size;
      } else if (direction === 'left') {
        x = 0;
      } else {
        x = cell.x * CELL_SIZE + CELL_SIZE - size;
      }
      const highlighted = slot.forceOpen === true || slot.autoBlocked === true;
      context.fillStyle = effectiveAllowed(slot)
        ? '#6fd39b'
        : highlighted
          ? '#e0b34a'
          : '#e05260';
      context.fillRect(x, y, size, size);
      if (highlighted) {
        context.strokeStyle = '#2a0d12';
        context.setLineDash([2, 2]);
        context.lineWidth = 1;
        context.strokeRect(x - 1, y - 1, size + 2, size + 2);
        context.setLineDash([]);
      }
    }
  }

  if (state.template.shape === 'L') {
    context.fillStyle = '#8fa8c8';
    context.fillText(
      'HUECO LIBRE',
      Math.floor(width * 0.75) * CELL_SIZE,
      Math.floor(height * 0.75) * CELL_SIZE,
    );
  }
}

function renderValidation(): void {
  const result = validateCurrent(state);
  const list = element<HTMLUListElement>('#validation-list');
  list.innerHTML = result.errors
    .map((error) => `<li class="validation-error">${error.code}: ${error.message}</li>`)
    .join('');
  const summary = element('#validation-summary');
  summary.innerHTML = result.ok
    ? '<div class="validation-ok">✓ Válida: puertas conectadas y entidades correctas</div>'
    : `<div class="validation-error">${result.errors.length} error(es)</div>`;
}

function renderJson(): void {
  element<HTMLTextAreaElement>('#json-output').value = exportTemplate(state.template);
}

function renderSelection(): void {
  element('#selection-info').textContent =
    state.selection.length === 0
      ? 'Selección: ninguna (los espejos afectan a toda la sala)'
      : `Selección: ${state.selection.length} celda(s)`;
}

function renderButtons(): void {
  for (const button of app!.querySelectorAll<HTMLButtonElement>('[data-tool]')) {
    button.classList.toggle('active', button.dataset.tool === state.tool);
  }
  for (const button of app!.querySelectorAll<HTMLButtonElement>('[data-layer]')) {
    button.classList.toggle('active', button.dataset.layer === state.layer);
  }
  element<HTMLButtonElement>('#btn-undo').disabled = state.history.length === 0;
  element<HTMLButtonElement>('#btn-redo').disabled = state.future.length === 0;
  const valid = validateCurrent(state).ok;
  element<HTMLButtonElement>('#btn-save').disabled = !valid;
  element<HTMLButtonElement>('#btn-playtest').disabled = !valid;
}

function renderTools(): void {
  const tools: { id: EditorTool; label: string }[] = [
    { id: 'brush', label: 'Pincel (B)' },
    { id: 'eraser', label: 'Borrador (E)' },
    { id: 'select', label: 'Selección (S)' },
  ];
  element('#tools').innerHTML = tools
    .map((tool) => `<button type="button" data-tool="${tool.id}">${tool.label}</button>`)
    .join('');

  const groups = [...new Set(EDITOR_LAYERS.map((layer) => layer.group))];
  element('#palette').innerHTML = groups
    .map(
      (group) => `
        <div class="palette-group">
          <h3>${group}</h3>
          <div class="toolbar">
            ${EDITOR_LAYERS.filter((layer) => layer.group === group)
              .map(
                (layer) =>
                  `<button type="button" data-layer="${layer.id}">${layer.label}</button>`,
              )
              .join('')}
          </div>
        </div>
      `,
    )
    .join('');
}

function cellFromEvent(event: MouseEvent): { x: number; y: number } | null {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * state.template.size.width);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * state.template.size.height);
  if (x < 0 || y < 0 || x >= state.template.size.width || y >= state.template.size.height) {
    return null;
  }
  return { x, y };
}

/** Mapa de la celda de marco clicada a la ranura canónica que representa. */
function doorSlotFromEvent(event: MouseEvent): {
  direction: DoorDirection;
  index: number;
  edgeCell?: number;
} | null {
  const cell = cellFromEvent(event);
  if (!cell) {
    return null;
  }
  const { size, doors } = state.template;
  for (const direction of ['up', 'down', 'left', 'right'] as const) {
    for (const slot of doors[direction]) {
      const marker = doorCellForSize(direction, slot, size);
      if (marker.x !== cell.x || marker.y !== cell.y) {
        continue;
      }
      return {
        direction,
        index: slot.index,
        ...(slot.edgeCell === undefined ? {} : { edgeCell: slot.edgeCell }),
      };
    }
  }
  return null;
}

canvas.addEventListener('dblclick', (event) => {
  const slot = doorSlotFromEvent(event);
  if (!slot) {
    return;
  }
  event.preventDefault();
  doorDirection.value = slot.direction;
  element<HTMLInputElement>('#door-index').value = String(slot.index);
  apply(toggleDoor(state, slot.direction, slot.index, slot.edgeCell));
  setStatus(
    `Puerta ${slot.direction}[${slot.index}] alternada (doble clic en el marco)`,
  );
});

canvas.addEventListener('pointerdown', (event) => {
  const cell = cellFromEvent(event);
  if (!cell) {
    return;
  }
  // Las celdas de marco con ranura son exclusivas del doble clic: pintarlas
  // accidentalmente no debe borrar su estado.
  if (doorSlotFromEvent(event)) {
    return;
  }
  canvas.setPointerCapture(event.pointerId);
  painting = true;
  dragStart = cell;
  lastPainted = '';

  if (state.tool === 'select') {
    apply(toggleSelected(state, cell.x, cell.y));
  } else if (state.tool === 'eraser') {
    apply(eraseCell(state, cell.x, cell.y));
  } else {
    apply(paintCell(state, cell.x, cell.y));
    lastPainted = cellKey(cell.x, cell.y);
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (!painting) {
    return;
  }
  const cell = cellFromEvent(event);
  if (!cell || cellKey(cell.x, cell.y) === lastPainted) {
    return;
  }
  lastPainted = cellKey(cell.x, cell.y);

  if (state.tool === 'select' && dragStart) {
    apply(selectRect(state, dragStart, cell));
  } else if (state.tool === 'eraser') {
    apply(eraseCell(state, cell.x, cell.y));
  } else {
    apply(paintCell(state, cell.x, cell.y));
  }
});

const stopPainting = (): void => {
  painting = false;
  dragStart = null;
  lastPainted = '';
};
canvas.addEventListener('pointerup', stopPainting);
canvas.addEventListener('pointercancel', stopPainting);

app!.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const toolButton = target.closest<HTMLButtonElement>('[data-tool]');
  if (toolButton?.dataset.tool) {
    apply({ ...state, tool: toolButton.dataset.tool as EditorTool });
    return;
  }
  const layerButton = target.closest<HTMLButtonElement>('[data-layer]');
  if (layerButton?.dataset.layer) {
    const layer = EDITOR_LAYERS.find((item) => item.id === layerButton.dataset.layer);
    if (layer) {
      apply({ ...state, layer: layer.id });
    }
  }
});

element<HTMLButtonElement>('#btn-undo').addEventListener('click', () => apply(undo(state), true));
element<HTMLButtonElement>('#btn-redo').addEventListener('click', () => apply(redo(state), true));
element<HTMLButtonElement>('#btn-mirror-h').addEventListener('click', () =>
  apply(mirrorSelection(state, 'h')),
);
element<HTMLButtonElement>('#btn-mirror-v').addEventListener('click', () =>
  apply(mirrorSelection(state, 'v')),
);
element<HTMLButtonElement>('#btn-clear-selection').addEventListener('click', () =>
  apply(clearSelection(state)),
);
metaShape.addEventListener('change', () => {
  const next = applyShape(state, metaShape.value as RoomShape);
  apply(next, true);
  setStatus(
    next === state
      ? 'La sala ya tiene esa forma'
      : 'Forma aplicada: grid regenerado sin muros internos',
  );
});
doorDirection.addEventListener('change', () => {
  element<HTMLInputElement>('#door-index').value = String(
    state.template.doors[doorDirection.value as DoorDirection][0]?.index ?? 0,
  );
});
element<HTMLButtonElement>('#btn-door').addEventListener('click', () => {
  const direction = doorDirection.value as DoorDirection;
  const index = Number(element<HTMLInputElement>('#door-index').value);
  apply(toggleDoor(state, direction, index));
  setStatus(`Puerta ${direction}[${index}] alternada`);
});
element<HTMLButtonElement>('#btn-playtest').addEventListener('click', () => {
  if (!validateCurrent(state).ok) {
    setStatus('Corrige los errores de validación antes de hacer playtest');
    return;
  }
  savePlaytestTemplate(state.template, window.localStorage);
  window.open('/index.html?playtest=1', '_blank', 'noopener');
  setStatus(
    validateCurrent(state).ok
      ? 'Playtest abierto en una pestaña nueva'
      : 'Playtest abierto, pero la sala tiene errores de validación',
  );
});
element<HTMLButtonElement>('#btn-new').addEventListener('click', () => {
  const id = freshRoomId();
  const blank = createBlankRoomTemplate(id);
  sourceFileName = safeRoomFileName(id);
  autoFileName = true;
  apply(createEditorState(blank), true);
  setStatus('Nueva sala creada con grid vacío');
});

type MetaKey = 'id' | 'type' | 'biome' | 'floor' | 'weight' | 'lockDoors' | 'activeCharges';
const metaInputs: { selector: string; key: MetaKey; parse: (raw: string) => string | number | boolean }[] = [
  { selector: '#meta-id', key: 'id', parse: (raw) => raw },
  { selector: '#meta-type', key: 'type', parse: (raw) => raw as RoomType },
  { selector: '#meta-biome', key: 'biome', parse: (raw) => raw as RoomBiome },
  { selector: '#meta-floor', key: 'floor', parse: (raw) => Number(raw) as FloorIndex },
  { selector: '#meta-weight', key: 'weight', parse: Number },
  { selector: '#meta-lock', key: 'lockDoors', parse: (raw) => raw === 'true' },
  { selector: '#meta-charges', key: 'activeCharges', parse: Number },
];

for (const input of metaInputs) {
  const field = element<HTMLInputElement | HTMLSelectElement>(input.selector);
  const eventName = field instanceof HTMLInputElement && field.type === 'checkbox' ? 'change' : 'input';
  field.addEventListener(eventName, () => {
    const raw =
      field instanceof HTMLInputElement && field.type === 'checkbox'
        ? String(field.checked)
        : field.value;
    const value = input.parse(raw);
    const template = { ...state.template, [input.key]: value } as RoomTemplate;
    if (input.key === 'id' && autoFileName) {
      sourceFileName = safeRoomFileName(String(value));
      element<HTMLInputElement>('#filename').value = sourceFileName;
    }
    apply({ ...state, template });
  });
}

element<HTMLButtonElement>('#btn-apply-json').addEventListener('click', () => {
  try {
    const text = element<HTMLTextAreaElement>('#json-output').value;
    const imported = importTemplate(text);
    if (imported.id !== state.template.id) {
      sourceFileName = safeRoomFileName(imported.id);
      autoFileName = true;
    }
    apply(createEditorState(imported), true);
    setStatus('JSON aplicado y validado');
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error));
  }
});

element<HTMLButtonElement>('#btn-import-file').addEventListener('click', () => {
  element<HTMLInputElement>('#file-import').click();
});
element<HTMLInputElement>('#file-import').addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) {
    return;
  }
  try {
    apply(createEditorState(importTemplate(await file.text())), true);
    sourceFileName = safeRoomFileName(file.name);
    autoFileName = false;
    element<HTMLInputElement>('#filename').value = sourceFileName;
    setStatus(`Importada ${file.name}`);
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error));
  }
  input.value = '';
});

function fileName(): string {
  const raw = element<HTMLInputElement>('#filename').value.trim();
  return safeRoomFileName(raw || state.template.id);
}

element<HTMLInputElement>('#filename').addEventListener('input', () => {
  autoFileName = false;
});

element<HTMLButtonElement>('#btn-download').addEventListener('click', () => {
  const blob = new Blob([exportTemplate(state.template)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName();
  link.click();
  URL.revokeObjectURL(url);
  setStatus(`Descargada ${fileName()}`);
});

element<HTMLButtonElement>('#btn-save').addEventListener('click', async () => {
  if (!validateCurrent(state).ok) {
    setStatus('Corrige los errores de validación antes de guardar');
    return;
  }
  try {
    const response = await fetch('/__room-editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: fileName(), content: exportTemplate(state.template) }),
    });
    if (!response.ok) {
      throw new Error(await response.text());
    }
    const saved = (await response.json().catch(() => null)) as { path?: string } | null;
    const savedName = saved?.path?.split('/').pop();
    if (savedName) {
      sourceFileName = savedName;
      autoFileName = false;
      element<HTMLInputElement>('#filename').value = savedName;
    }
    setStatus(`Guardada en content/rooms/${savedName ?? fileName()}`);
  } catch (error) {
    setStatus(`No se pudo guardar: ${error instanceof Error ? error.message : String(error)}`);
  }
});

window.addEventListener('keydown', (event) => {
  const target = event.target as HTMLElement | null;
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
    return;
  }
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === 'z') {
    event.preventDefault();
    apply(event.shiftKey ? redo(state) : undo(state), true);
    return;
  }
  if ((event.ctrlKey || event.metaKey) && key === 'y') {
    event.preventDefault();
    apply(redo(state), true);
    return;
  }
  if (key === 'b') {
    apply({ ...state, tool: 'brush' });
  } else if (key === 'e') {
    apply({ ...state, tool: 'eraser' });
  } else if (key === 's') {
    apply({ ...state, tool: 'select' });
  } else if (key === 'h') {
    apply(mirrorSelection(state, 'h'));
  } else if (key === 'v') {
    apply(mirrorSelection(state, 'v'));
  }
});

renderTools();
apply(state, true);

// El canvas 2D no se repinta solo cuando termina de cargar la web font.
void document.fonts.load('13px Upheaval').then(() => drawCanvas());
