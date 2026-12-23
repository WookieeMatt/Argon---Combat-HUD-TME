// The Mutant Epoch for Argon - Combat HUD. Everything it rolls goes through the system's API (game.tme).
/* The system's torn-paper icons. */
const scrap = name => `systems/mutant-epoch/assets/icons/p/${name}.svg`;
const ID = "enhancedcombathud-mutant-epoch";
const TYPES = ["character", "creature", "robot", "drone", "vehicle", "computer"];
const MACHINES = ["robot", "drone", "vehicle", "computer"];
const COMMANDS = ["manual", "follow", "overwatch", "ram", "engage", "track", "idsb", "observe", "dormant"];

const loc = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));
const own = (key, data) => loc(`TMEHUD.${key}`, data);
const enrich = (text, item) => foundry.applications.ux.TextEditor.implementation.enrichHTML(text ?? "", { relativeTo: item });
const signed = n => (n > 0 ? `+${n}` : `${n}`);

Hooks.once("init", () => {
  game.settings.register(ID, "showOnSelect", {
    name: "TMEHUD.showOnSelect", hint: "TMEHUD.showOnSelectHint", scope: "client", config: true, type: Boolean, default: true
  });
});

/* Selecting a token brings up its HUD, for players, assistants and the Game Master alike. */
function show(token) {
  if (!game.settings.get(ID, "showOnSelect")) return;
  if (token?.actor?.isOwner && TYPES.includes(token.actor.type)) ui.ARGON?.bind(token);
}
Hooks.on("controlToken", (token, controlled) => controlled && show(token));
Hooks.once("ready", () => show(canvas?.tokens?.controlled[0]));

/* Buttons that come and go (meat shield, bleeding, orders) need the HUD drawn again. */
const redraw = foundry.utils.debounce(() => ui.ARGON?.rendered && ui.ARGON.refresh(), 250);
const shown = document => ui.ARGON?._actor && (document === ui.ARGON._actor || document.parent === ui.ARGON._actor);
Hooks.on("updateActor", actor => shown(actor) && redraw());
Hooks.on("createActiveEffect", effect => shown(effect) && redraw());
Hooks.on("deleteActiveEffect", effect => shown(effect) && redraw());

Hooks.on("argonInit", CoreHud => {
  const ARGON = CoreHud.ARGON;
  const { ActionPanel } = ARGON.MAIN;
  const { ActionButton, ButtonPanelButton, ItemButton } = ARGON.MAIN.BUTTONS;
  const { ButtonPanel } = ARGON.MAIN.BUTTON_PANELS;
  const { DrawerPanel, DrawerButton } = ARGON.DRAWER;

  // Argon finds a component's template by the name of the class it extends, so each class extends a core one directly.

  class TmePortrait extends ARGON.PORTRAIT.PortraitPanel {
    get description() {
      const { type } = this.actor;
      if (type !== "character") return loc(`TYPES.Actor.${type}`);
      const kind = this.actor.system.details?.type;
      return [kind && loc(`TME.Type.${kind}`), own("rank", { n: this.actor.system.rank })].filter(Boolean).join(", ");
    }

    get isDead() {
      return ["dead", "wrecked"].includes(this.actor.system.derived.injury);
    }

    async getStatBlocks() {
      const s = game.tme.status(this.actor);
      const derived = this.actor.system.derived;
      const health = [{ text: `${loc("TME.Trait.end.abbr")} ${s.endurance}/${s.max}`, color: s.endurance <= s.max / 3 ? "#ff6a5a" : "#ffffff" }];
      if (s.damage.stun) health.push({ text: ` ${loc("TME.Stun")} ${s.damage.stun}`, color: "#ffd24a" });
      const blocks = [health];
      if (s.injury !== "ok") blocks.push([{ text: loc(`TME.Injury.${s.injury}`), color: "#ff6a5a" }]);
      const line = [`${own("dv")} ${signed(derived.dv ?? 0)}`];
      if (Number.isFinite(derived.forceField) && derived.forceField) line.push(`${loc("TME.ForceField")} ${derived.forceField}`);
      if (s.run) line.push(`${loc("TME.Move")} ${Math.round(s.run)}m`);
      blocks.push([{ text: line.join(" · "), color: "#cccccc" }]);
      return blocks;
    }

    async _getButtons() {
      const buttons = await super._getButtons();
      const machine = MACHINES.includes(this.actor.type);
      buttons.unshift(machine
        ? { id: "repair", icon: "fas fa-screwdriver-wrench", label: loc("TME.Repair"), onClick: () => game.tme.repair({ actor: this.actor }) }
        : { id: "rest", icon: "fas fa-bed", label: loc("TME.Heal"), onClick: () => game.tme.rest({ actor: this.actor }) });
      return buttons;
    }
  }

  /* The side drawer: hazard checks and skills. Conditions are Argon's own list beside it. */
  class TmeDrawer extends DrawerPanel {
    get title() {
      return own("checks");
    }

    get categories() {
      const actor = this.actor;
      const traits = Object.entries(game.tme.status(actor).traits).map(([key, value]) => new DrawerButton([
        { label: loc(`TME.Trait.${key}.label`), onClick: () => game.tme.hazardCheck(key, { actor }) },
        { label: value, onClick: () => game.tme.hazardCheck(key, { actor }) }
      ]));
      const skills = actor.items.filter(i => i.type === "skill").sort((a, b) => a.name.localeCompare(b.name)).map(item => new DrawerButton([
        { label: foundry.utils.escapeHTML(item.name), onClick: () => game.tme.skill(item.id, { actor }) },
        { label: item.system.level, onClick: () => game.tme.skill(item.id, { actor }) }
      ]));
      const list = (title, buttons, right) => ({ gridCols: "7fr 2fr", captions: [{ label: title }, { label: right }], buttons });
      const categories = [];
      if (traits.length) categories.push(list("TME.HazardCheck", traits, ""));
      if (skills.length) categories.push(list("TMEHUD.skills", skills, "TMEHUD.points"));
      return categories;
    }
  }

  /** A button for an item, with the book's words as its tooltip. */
  class TmeItemButton extends ItemButton {
    constructor({ item, entry = null, mode = "attack", ...rest }) {
      super({ item, ...rest });
      this.entry = entry;
      this.mode = mode;
    }

    get hasTooltip() {
      return true;
    }

    /* Read from the item each time, so shots and uses stay right. */
    get row() {
      if (!this.item) return null;
      const list = this.mode === "power" ? game.tme.powers(this.actor) : game.tme.attacks(this.actor);
      return list.find(r => r.item === this.item) ?? this.entry;
    }

    get label() {
      const row = this.row;
      return row?.on ? own("on", { name: this.item.name }) : this.item?.name;
    }

    get quantity() {
      if (this.mode === "gear") return this.item.system.quantity;
      const row = this.row;
      return row?.shots ? row.shots.value : row?.uses ? row.uses.left : null;
    }

    async getTooltipData() {
      const item = this.item;
      if (!item) return null;
      const row = this.mode === "attack" ? this.row : null;
      const details = [];
      if (row) {
        details.push({ label: "TME.SV", value: `01-${row.sv}` });
        if (row.damage) details.push({ label: "TMEHUD.damage", value: row.damage });
        if (row.range) details.push({ label: "TMEHUD.range", value: `${row.range}m` });
        if (row.shots) details.push({ label: "TMEHUD.shots", value: `${row.shots.value} / ${row.shots.max}` });
        if (row.uses) details.push({ label: "TMEHUD.uses", value: `${row.uses.left} / ${row.uses.max}` });
      }
      const hints = [];
      if (row?.shots) hints.push(own("rightReload"));
      if (this.mode === "power" && this.row?.toggles) hints.push(own("rightToggle"));
      return {
        title: foundry.utils.escapeHTML(item.name),
        subtitle: row?.body ? foundry.utils.escapeHTML(own("bodyOf", { name: row.body })) : loc(`TYPES.Item.${item.type}`),
        description: await enrich(item.system.description, item),
        details: details.map(d => ({ label: loc(d.label), value: d.value })),
        footerText: hints
      };
    }

    async _onLeftClick() {
      const actor = this.actor, id = this.item.id;
      if (this.mode === "power") return game.tme.power(id, { actor });
      if (this.mode === "gear") return game.tme.consume(id, { actor });
      return game.tme.attack(id, { actor });
    }

    async _onRightClick() {
      const actor = this.actor, row = this.row;
      if (this.mode === "power" && row?.toggles) return game.tme.toggle(this.item.id, { actor });
      if (this.mode === "attack" && row?.shots) return game.tme.reload(this.item.id, { actor });
    }
  }
  /** A button that opens a tray of items. */
  class TmeTray extends ButtonPanelButton {
    constructor({ id, label, icon, buttons }) {
      super();
      this._tray = { id, label, icon, buttons };
    }

    get label() {
      return this._tray.label;
    }

    get icon() {
      return this._tray.icon;
    }

    async _getPanel() {
      return new ButtonPanel({ id: this._tray.id, buttons: this._tray.buttons() });
    }
  }

  /** A plain button. */
  class TmeAction extends ActionButton {
    constructor({ label, icon, hint, run }) {
      super();
      this._act = { label, icon, hint, run };
    }

    get label() {
      return this._act.label;
    }

    get icon() {
      return this._act.icon;
    }

    get hasTooltip() {
      return !!this._act.hint;
    }

    async getTooltipData() {
      return { title: loc(this._act.label), description: this._act.hint ? loc(this._act.hint) : "" };
    }

    async _onLeftClick() {
      return this._act.run();
    }
  }

  class AttackPanel extends ActionPanel {
    get label() {
      return "TMEHUD.attack";
    }

    async _getButtons() {
      const actor = this.actor;
      const attacks = game.tme.attacks(actor);
      const powers = game.tme.powers(actor).filter(p => !p.hits);
      const gear = actor.items.filter(i => i.type === "gear" && i.system.use && i.system.quantity > 0);
      const buttons = [
        new TmeItemButton({ item: null, isWeaponSet: true, isPrimary: true }),
        new TmeItemButton({ item: null, isWeaponSet: true })
      ];
      if (attacks.length) buttons.push(new TmeTray({
        id: "tme-attacks", label: "TMEHUD.attacks", icon: scrap("sword"),
        buttons: () => attacks.map(entry => new TmeItemButton({ item: entry.item, entry }))
      }));
      if (powers.length) buttons.push(new TmeTray({
        id: "tme-powers", label: "TMEHUD.powers", icon: scrap("bolt"),
        buttons: () => powers.map(entry => new TmeItemButton({ item: entry.item, entry, mode: "power" }))
      }));
      if (gear.length) buttons.push(new TmeTray({
        id: "tme-gear", label: "TMEHUD.gear", icon: scrap("bag"),
        buttons: () => gear.map(item => new TmeItemButton({ item, mode: "gear" }))
      }));
      return buttons;
    }
  }

  /* The sheet's own action buttons, only where they apply to this actor. */
  class SpecialPanel extends ActionPanel {
    get label() {
      return "TMEHUD.actions";
    }

    async _getButtons() {
      const actor = this.actor;
      const s = game.tme.status(actor);
      const on = { actor };
      const buttons = [];
      const add = (label, icon, run, hint) => buttons.push(new TmeAction({ label, icon: scrap(icon), run, hint }));
      if (actor.type === "character") add(s.holding ? "TME.Melee.drop" : "TME.Melee.meatShield", "shield", () => game.tme.meatShield(on), "TME.Hint.meatShield");
      if (s.dying) add("TME.Melee.minute", "medkit", () => game.tme.bleed(on));
      if (s.checksMorale) add("TME.Morale", "skull", () => game.tme.morale(on));
      if (s.canHack) add("TMEHUD.hack", "computer", () => game.tme.hack(on));
      if (s.hasBody && actor.type === "character" && !actor.system.vat?.jar) add("TME.Para.Spot", "eye", () => game.tme.spot(on), "TME.Hint.spot");
      if (s.struggles) add("TME.Para.Struggle", "fist", () => game.tme.struggle(on));
      if (s.abandoned) add("TME.Para.HourPasses", "gear", () => game.tme.hourPasses(on));
      if (actor.type === "vehicle") {
        add("TMEHUD.drive", "vehicle", () => game.tme.drive(on));
        add("TMEHUD.crash", "flame", () => game.tme.crash(on));
      }
      if (actor.type === "computer" && actor.system.apps?.shock) add("TME.App.shock", "bolt", () => game.tme.shock(on));
      if (actor.type === "drone") buttons.push(new TmeTray({
        id: "tme-orders", label: "TMEHUD.orders", icon: scrap("talk"),
        buttons: () => COMMANDS.map(order => new TmeAction({
          label: `TME.Command.${order}`, icon: scrap(actor.system.command === order ? "crosshair" : "person"),
          hint: `TME.CommandHint.${order}`, run: () => game.tme.command(order, on)
        }))
      }));
      return buttons;
    }
  }

  class TmeWeaponSets extends ARGON.WeaponSets {
    /* A new actor starts with its first three weapons in the three sets. */
    async getDefaultSets() {
      const weapons = this.actor.items.filter(i => i.type === "weapon").sort((a, b) => a.name.localeCompare(b.name));
      return Object.fromEntries([0, 1, 2].map(n => [n + 1, { primary: weapons[n]?.uuid ?? null, secondary: null }]));
    }

    async _onSetChange() {}
  }

  /* Counts meters moved against the run, and says so once when someone goes past it. It never blocks. */
  class TmeMovement extends ARGON.MovementHud {
    get movementMax() {
      const run = game.tme.status(this.actor)?.run ?? 0;
      return Math.max(1, Math.round(run / canvas.scene.dimensions.distance));
    }

    updateMovement() {
      super.updateMovement();
      const turn = `${game.combat?.id}.${game.combat?.round}.${game.combat?.turn}.${this.actor.uuid}`;
      if (this.movementUsed > this.movementMax && TmeMovement.warned !== turn) {
        TmeMovement.warned = turn;
        ui.notifications.warn(own("tooFar", { name: this.actor.name, run: game.tme.status(this.actor).run }));
      }
    }
  }

  CoreHud.definePortraitPanel(TmePortrait);
  CoreHud.defineDrawerPanel(TmeDrawer);
  CoreHud.defineMainPanels([AttackPanel, SpecialPanel, ARGON.PREFAB.MacroPanel, ARGON.PREFAB.PassTurnPanel]);
  CoreHud.defineWeaponSets(TmeWeaponSets);
  CoreHud.defineMovementHud(TmeMovement);
  CoreHud.defineSupportedActorTypes(TYPES);
});
