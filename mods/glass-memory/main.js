import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, TextView } from "gpui-base";
import { exec, focused, layout, panes, run, spaces, theme, window } from "herdr";
import { LIMIT, Offline, projectOf, projects, recent, search, sections, when } from "./engram.js";

const POLL = 15000;
const TIMEOUT = 8000;
const TYPE_COLORS = {
  architecture: "ansi4", decision: "ansi5", bugfix: "ansi1", discovery: "ansi6", learning: "ansi6",
  pattern: "ansi2", config: "ansi3", preference: "ansi3", session_summary: "ansi2",
};
const SECTION_COLORS = { what: "ansi4", why: "ansi5", where: "ansi6", learned: "ansi2", goal: "ansi4", discoveries: "ansi6", accomplished: "ansi2", "next steps": "ansi3" };

const glyph = (path, size) => svg(path).size(size).flex_none();
const mod = name => `mods/glass-memory/${name}.svg`;
const shipped = name => `mods/workspace-chrome/${name}.svg`;

const find = (node, id) => !node || node.id === id ? node : (node.children ?? []).reduce((hit, child) => hit ?? find(child, id), null) ?? null;

// The focused pane's folder, as Files and Changes do.
function location() {
  const space = spaces().find(s => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder || null, on };
}

export default class Memory extends View {
  init(_props, cx) {
    this.items = [];
    this.open = null;     // the memory shown below the list
    this.all = false;
    this.picked = null;   // a project chosen by hand; null follows the focused pane
    this.project = null;
    this.query = "";
    this.picking = null;  // the project list while choosing
    this.error = null;
    this.startError = null; // kept until Engram answers
    this.visit = 0;
    this.input = InputState.new({ placeholder: "Search memory (Enter)" });
    this.input.on("submit", (_e, cx) => this.find(this.input.value().trim(), cx));
    this.input.on("change", (_e, cx) => { if (!this.input.value() && this.query) this.find("", cx); });
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    cx.timer.every(POLL, cx => { if (!this.loading && this.shown()) this.load(cx); });
  }

  shown() {
    const root = layout(), panel = find(root, "panel");
    return window()?.active !== false && !(panel && (panel.hidden || find(root, "panel-body")?.active !== "memory"));
  }

  find(query, cx) {
    this.query = query;
    this.load(cx);
  }

  // What's on screen depends on these; results for an earlier set are dropped.
  key() {
    const { cwd, on } = location();
    return JSON.stringify([this.all, this.picked, this.all || this.picked ? null : [cwd, on]]);
  }

  load(cx) {
    const visit = ++this.visit, context = this.key();
    if (context !== this.context) Object.assign(this, { items: [], open: null, project: this.picked });
    const request = JSON.stringify([context, this.query]);
    this.context = context;
    this.loading = true;
    cx.spawn(async cx => {
      let next;
      try {
        next = await this.within(cx, this.read());
      } catch (error) {
        if (visit !== this.visit) return;
        this.loading = false;
        this.fail(error);
        // A failed refresh keeps what's being read; results for another request would mislead.
        if (this.loaded !== request) { this.items = []; this.open = null; }
        cx.notify();
        return;
      }
      if (visit !== this.visit) return;
      this.loading = false;
      this.loaded = request;
      Object.assign(this, { error: null, offline: false, startError: null }, next);
      const open = this.items.find(m => m.id === this.open?.id);
      this.open = open ?? (next.error ? null : this.items[0] ?? null);
      cx.notify();
    });
  }

  // fetch has no timeout of its own.
  within(cx, work) {
    return Promise.race([work, cx.sleep(TIMEOUT).then(() => { throw new Error("Engram isn't answering"); })]);
  }

  fail(error) {
    Object.assign(this, { error: error.message, offline: error instanceof Offline });
  }

  async read() {
    const { all, picked, query } = this, { cwd, on } = location();
    let project = null;
    if (!all) {
      project = picked ?? (cwd && !on ? await projectOf(cwd) : null);
      if (!project) return { project, items: [], error: on ? `Engram can't match folders on ${on}. Choose a project.` : "No Engram project for this folder. Choose one." };
    }
    return { project, items: query ? await search(query, project) : await recent(project) };
  }

  choose(cx) {
    if (this.picking) { this.picking = null; cx.notify(); return; }
    cx.spawn(async cx => {
      try { this.picking = (await this.within(cx, projects())).sort((a, b) => b.observation_count - a.observation_count); }
      catch (error) { this.fail(error); }
      cx.notify();
    });
  }

  pick(project, cx) {
    Object.assign(this, { picked: project, all: false, picking: null });
    this.load(cx);
  }

  start(cx) {
    this.loading = true;
    this.startError = null;
    cx.notify();
    cx.spawn(async cx => {
      let failed = null;
      try {
        const result = await exec("engram", ["run", "-d"], { timeout: 15000 });
        if (result.code !== 0) failed = result.stderr.trim().split("\n").at(-1) || "Engram didn't start";
      } catch { failed = "The engram command isn't installed or isn't on PATH"; }
      if (failed) { this.loading = false; this.startError = failed; cx.notify(); return; }
      this.load(cx);
    });
  }

  button(t, id, label, action, ...children) {
    return h_flex().id(id).h(26).min_w(26).px(5).gap(3).flex_none().items_center().justify_center().rounded(7).text_color(t.accent)
      .hover(s => s.bg(t.hover)).cursor_pointer().accessibility_label(label).tooltip(label)
      .on_click((_e, cx) => action(cx)).children(children);
  }

  chip(t, text, token) {
    const color = token ? t[token] : t.muted;
    return div().flex_none().max_w(240).truncate().px(6).py(1).rounded(5).border_1().border_color(color.slice(0, 7) + "55").bg(color.slice(0, 7) + "1f")
      .text_size(11).text_color(color).child(text);
  }

  header(t) {
    return h_flex().h(40).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(glyph(mod("brain"), 15).text_color(t.muted))
      .child(div().flex_none().text_size(14).font_semibold().child("Memory"))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(`Engram · ${this.all ? "all projects" : this.project ?? (this.loading ? "…" : "no project")}`))
      .child(this.button(t, "memory-project", "Choose project", cx => this.choose(cx), glyph(shipped("folder"), 14), glyph(shipped("chevron-down"), 12)))
      .child(this.button(t, "memory-close", "Close panel", () => run("layout.hide", { id: "panel" }), glyph(shipped("x"), 14)));
  }

  tools(t) {
    const segment = (id, label, all) => div().id(id).px(10).py(4).rounded(6).text_size(12).cursor_pointer()
      .when(this.all === all, el => el.bg(t.selected).font_medium().text_color(t.foreground))
      .when(this.all !== all, el => el.text_color(t.muted).hover(s => s.bg(t.hover)))
      .on_click((_e, cx) => { this.all = all; this.picking = null; this.load(cx); cx.notify(); }).child(label);
    return v_flex().flex_none().p(12).gap(8).border_b(1).border_color(t.border)
      .child(h_flex().id("memory-search").h(32).px(10).gap(9).items_center().rounded(8).border_1().border_color(this.typing ? t.accent : t.border)
        .cursor_text().on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_key_down((e, cx) => {
          if (e.key !== "escape") return;
          cx.stop_propagation();
          if (this.input.value()) { this.input.set_value(""); if (this.query) this.find("", cx); }
          else this.input.blur();
        })
        .child(glyph(shipped("search"), 14).text_color(t.dim))
        .child(Input.new(this.input).flex_1().h_full().text_size(12.5).text_color(t.foreground)))
      .child(h_flex().items_center().justify_between()
        .child(h_flex().p(3).gap(2).rounded(8).border_1().border_color(t.border)
          .child(segment("memory-this", "This project", false)).child(segment("memory-all", "All projects", true)))
        .child(this.button(t, "memory-refresh", "Refresh", cx => { this.load(cx); cx.notify(); },
          this.loading ? glyph(shipped("spinner"), 14).spin(900) : glyph(mod("refresh"), 14))));
  }

  row(t, m) {
    return v_flex().id(`memory-${m.id}`).flex_none().px(10).py(7).gap(4).rounded(8).border_1().cursor_pointer()
      .border_color(this.open?.id === m.id ? t.border : "#00000000")
      .when(this.open?.id === m.id, el => el.bg(t.selected)).hover(s => s.bg(t.hover))
      .on_click((_e, cx) => { this.open = m; cx.notify(); })
      .child(h_flex().gap(8).items_center().child(this.chip(t, m.type, TYPE_COLORS[m.type]))
        .child(div().flex_1().min_w(0).truncate().text_size(13).child(m.title)))
      .child(h_flex().gap(8).text_size(11).text_color(t.dim).child(when(m.created_at))
        .when(this.all && Boolean(m.project), el => el.child(div().min_w(0).truncate().child(m.project))));
  }

  projectRows(t) {
    const row = (id, label, count, on, project) => h_flex().id(id).h(30).flex_none().px(10).gap(8).items_center().rounded(7).cursor_pointer().text_size(12.5)
      .when(on, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).on_click((_e, cx) => this.pick(project, cx))
      .child(div().flex_1().min_w(0).truncate().child(label)).when(count !== null, el => el.child(div().flex_none().text_color(t.dim).child(String(count))));
    return [row("memory-follow", "Follow the focused pane", null, !this.picked, null),
      ...this.picking.map(p => row(`memory-project-${p.name}`, p.name, p.observation_count, this.picked === p.name, p.name))];
  }

  notice(t) {
    const text = this.startError ?? this.error ?? (this.loading ? "Loading memories…" : this.query ? `Nothing found for "${this.query}"` : "No memories yet");
    return v_flex().p(8).gap(10).items_start().text_size(12).text_color(t.dim).child(text)
      .when(Boolean(this.offline) && !this.loading, el => el.child(div().id("memory-start").px(10).py(5).rounded(7).bg(t.raised).text_color(t.foreground)
        .cursor_pointer().hover(s => s.bg(t.hover)).on_click((_e, cx) => this.start(cx)).child("Start Engram")));
  }

  detail(t, m) {
    const body = (key, text) => TextView.markdown(`memory-text-${m.id}-${key}`, text).raw_html(false).selectable(true);
    // The id names the memory, so a new one starts at the top.
    return v_flex().id(`memory-detail-${m.id}`).flex_1().min_h(0).p(14).gap(10).border_t(1).border_color(t.border).overflow_y_scrollbar()
      .child(div().flex_none().text_size(15).line_height("22px").font_semibold().child(m.title))
      .child(h_flex().flex_none().flex_wrap().gap(5)
        .child(this.chip(t, `#${m.id}`)).child(this.chip(t, m.type, TYPE_COLORS[m.type])).child(this.chip(t, this.all ? m.project ?? m.scope : m.scope, "ansi4"))
        .when(Boolean(m.topic_key), el => el.child(this.chip(t, m.topic_key, "ansi3")))
        .child(this.chip(t, `${m.revision_count} ${m.revision_count === 1 ? "revision" : "revisions"}`)))
      .child(v_flex().flex_none().p(14).gap(14).rounded(10).border_1().border_color(t.border).bg(t.raised.slice(0, 7) + "66").text_size(12.5).line_height("20px")
        .children(sections(m.content).map((s, i) => v_flex().gap(5).items_start()
          .when(Boolean(s.label), el => el.child(s.label.length <= 32 ? this.chip(t, s.label, SECTION_COLORS[s.label.toLowerCase()])
            : div().w_full().min_w(0).font_semibold().child(s.label)))
          .when(Boolean(s.text), el => el.child(div().w_full().min_w(0).child(body(i, s.text)))))));
  }

  render(cx) {
    if (this.key() !== this.context) this.load(cx);
    const t = theme(), list = this.picking ? this.projectRows(t) : this.items.map(m => this.row(t, m));
    return v_flex().id("memory").size_full().min_h(0).overflow_hidden().text_color(t.foreground)
      .child(this.header(t)).child(this.tools(t))
      .when(Boolean(this.error) && list.length > 0, el => el.child(div().flex_none().px(14).py(6).border_b(1).border_color(t.border)
        .text_size(12).text_color(t.blocked).child(this.error ?? "")))
      .child(v_flex().id(this.picking ? "memory-projects" : "memory-list").flex_1().min_h(0).p(8).gap(2).overflow_y_scrollbar()
        .children(list).when(!list.length, el => el.child(this.notice(t)))
        .when(!this.picking && this.items.length >= LIMIT, el => el.child(div().px(10).py(6).text_size(11).text_color(t.dim).child(`Showing ${LIMIT}. Search to find others.`))))
      .when(Boolean(this.open) && !this.picking, el => el.child(this.detail(t, this.open)));
  }
}
