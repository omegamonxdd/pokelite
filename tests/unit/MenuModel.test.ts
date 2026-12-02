import { describe, expect, it } from 'vitest';
import { MenuModel, type MenuOption } from '../../src/game/ui/MenuModel';

function options(): MenuOption[] {
  return [
    { id: 'newGame', label: 'NUEVA', enabled: true },
    { id: 'continue', label: 'CONTINUAR', enabled: false },
    { id: 'pokedex', label: 'POKÉDEX', enabled: false },
    { id: 'options', label: 'OPCIONES', enabled: true },
    { id: 'credits', label: 'CRÉDITOS', enabled: true },
  ];
}

describe('MenuModel', () => {
  it('empieza en la primera opción habilitada', () => {
    const model = new MenuModel(options());
    expect(model.index).toBe(0);
    expect(model.current.id).toBe('newGame');
  });

  it('hace wrap-around hacia adelante y hacia atrás', () => {
    const model = new MenuModel(options());
    model.move(-1);
    expect(model.current.id).toBe('credits');
    model.move(1);
    expect(model.current.id).toBe('newGame');
  });

  it('salta las opciones deshabilitadas', () => {
    const model = new MenuModel(options());
    model.move(1);
    expect(model.current.id).toBe('options');
    model.move(1);
    expect(model.current.id).toBe('credits');
  });

  it('no selecciona una opción deshabilitada', () => {
    const model = new MenuModel(options());
    model.setIndex(1);
    expect(model.index).toBe(0);
    expect(model.select()).toBe('newGame');
  });

  it('mueve la selección al deshabilitar la opción actual', () => {
    const model = new MenuModel(options());
    model.setEnabled('newGame', false);
    expect(model.current.id).toBe('options');
  });

  it('cambia etiquetas sin mover la selección', () => {
    const model = new MenuModel(options());
    model.move(1);
    expect(model.current.id).toBe('options');
    model.setLabel('audio', 'AUDIO: ON');
    model.setLabel('options', 'OPCIONES ✓');
    expect(model.index).toBe(3);
    expect(model.current.label).toBe('OPCIONES ✓');
  });

  it('devuelve null si no queda ninguna opción habilitada', () => {
    const model = new MenuModel(options());
    model.setEnabled('newGame', false);
    model.setEnabled('options', false);
    model.setEnabled('credits', false);
    expect(model.select()).toBeNull();
    model.move(1);
    expect(model.select()).toBeNull();
  });

  it('rechaza una lista vacía', () => {
    expect(() => new MenuModel([])).toThrow();
  });
});
