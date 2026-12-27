// Just enough of the obsidian module to run Store and the modals in node.
export class TFile { constructor(public path = "") {} get basename() { return this.path.replace(/^.*\/|\.md$/g, ""); } }
export class TFolder {}
export const normalizePath = (p: string) => p;
export const setIcon = () => {};
export const notices: string[] = [];
export class Notice { constructor(m: string) { notices.push(m); } }

/** Answers every call with itself: for UI code whose result the test does not look at. */
export const anything: any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => "" : anything), apply: () => anything, set: () => true });
export const opened: Modal[] = [];
export class Modal {
  titleEl = anything; scope = anything; closed = false;
  /** Form controls the test can type into. */
  controls: { value: string; className: string }[] = [];
  contentEl: any = { addClass() {}, empty() {}, createDiv: () => anything, createEl: () => anything, querySelector: () => null, querySelectorAll: () => this.controls };
  constructor(public app: unknown) {}
  onOpen() {}
  open() { opened.push(this); this.onOpen(); }
  close() { this.closed = true; }
}
export class FuzzySuggestModal extends Modal { setPlaceholder() {} }
class Control {
  buttonEl = anything;
  setValue() { return this; } onChange() { return this; } addOptions() { return this; }
  setButtonText() { return this; } setTooltip() { return this; } setCta() { return this; } setWarning() { return this; } onClick() { return this; }
}
export class Setting {
  settingEl = anything;
  setName() { return this; }
  addText(f: (c: Control) => void) { f(new Control()); return this; }
  addTextArea(f: (c: Control) => void) { f(new Control()); return this; }
  addDropdown(f: (c: Control) => void) { f(new Control()); return this; }
  addButton(f: (c: Control) => void) { f(new Control()); return this; }
}
