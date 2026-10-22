import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PvpCombat } from '../../src/systems/pvp';

class LabElement {
  textContent = ''; innerHTML = ''; disabled = false; offsetWidth = 0; isContentEditable = false; tagName = 'BUTTON';
  dataset: Record<string, string> = {};
  classList = { add() {}, remove() {}, toggle() {} };
  handlers = new Map<string, (event: any) => void>();
  addEventListener(type: string, handler: (event: any) => void) { this.handlers.set(type, handler); }
  setAttribute() {}
  closest() { return this; }
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });

describe('PvP duel page terminal input wiring', () => {
  it.each(['button', 'keyboard'])('rejects %s-first self skills immediately after death on a non-render frame, then reset restores actions', async firstInput => {
    const lab = await import('../../src/data/pvp/lab');
    const elements = new Map<string, LabElement>();
    const get = (key: string) => { if (!elements.has(key)) elements.set(key, new LabElement()); return elements.get(key)!; };
    const windowEvents = new Map<string, (event: any) => void>();
    let nextFrame: (timestamp: number) => void = () => {};
    vi.stubGlobal('HTMLElement', LabElement);
    vi.stubGlobal('document', {
      hidden: false, querySelector: get, getElementById: (id: string) => get(`#${id}`),
      addEventListener() {},
    });
    vi.stubGlobal('window', { addEventListener: (type: string, handler: (event: any) => void) => windowEvents.set(type, handler) });
    vi.stubGlobal('requestAnimationFrame', (handler: (timestamp: number) => void) => { nextFrame = handler; });
    const root = get('#pvp-lab') as LabElement & { querySelector: typeof get; querySelectorAll: () => LabElement[] };
    root.querySelector = get;
    root.querySelectorAll = () => [...elements.values()];
    const cores: PvpCombat[] = [];
    const create = lab.createPvpLabCombat;
    vi.spyOn(lab, 'createPvpLabCombat').mockImplementation(() => { const core = create(); cores.push(core); return core; });
    await import('../../src/pvp-lab');
    const click = (id: string) => get(id).handlers.get('click')!({});
    const skillClick = (skill: string) => {
      const button = get(`skill-${skill}`); button.dataset = { actor: 'sentinel', skill };
      root.handlers.get('click')!({ target: button });
    };
    // Use actual click handlers to prepare the lethal bolt, not a test-only core mutation.
    for (let cast = 0; cast < 9; cast++) { skillClick('bolt'); click('#step-large'); click('#step-large'); }
    skillClick('bolt'); click('#toggle');
    nextFrame(0);
    for (let at = 16; at <= 2000; at += 16) nextFrame(at);
    const atDeath = cores[0].snapshot();
    expect(atDeath.now).toBe(20000);
    expect(atDeath.actors.find(actor => actor.id === 'arcanist')!.health).toBe(0);
    // Without terminal synchronization the last throttled render would be at 1968ms.
    expect(get('#play-status').textContent).toContain('對局結束');
    expect(get('#toggle').disabled).toBe(true);
    nextFrame(2016);
    expect(cores[0].snapshot().now).toBe(20000);
    const keyPress = () => windowEvents.get('keydown')!({ key: 'a', target: get('#keyboard-target'), preventDefault() {} });
    if (firstInput === 'button') { skillClick('guard'); keyPress(); }
    else { keyPress(); skillClick('guard'); }
    const afterInputs = cores[0].snapshot();
    expect(afterInputs.events).toEqual(atDeath.events);
    expect(afterInputs.actors[0].cooldowns).toEqual(atDeath.actors[0].cooldowns);
    expect(afterInputs.actors[0].auras).toEqual(atDeath.actors[0].auras);
    expect(get('#play-status').textContent).toContain('對局結束');
    click('#reset');
    expect(get('#toggle').disabled).toBe(false);
    skillClick('guard');
    expect(cores).toHaveLength(2);
    expect(cores[1].snapshot().now).toBe(0);
    expect(cores[1].snapshot().actors[0].auras.some(aura => aura.kind === 'defense')).toBe(true);
    windowEvents.get('keydown')!({ key: 'a', target: get('#keyboard-target'), preventDefault() {} });
    expect(cores[1].snapshot().actors[0].auras.some(aura => aura.kind === 'attack')).toBe(true);
  });
});
