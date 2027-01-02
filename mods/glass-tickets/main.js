import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, TextView } from "gpui-base";
import { checking, exec, focused, layout, panes, run, spaces, theme, window } from "herdr";
import * as ado from "./ado.js";
import * as github from "./github.js";
import { matches, parseRemote, when } from "./tickets.js";

const POLL = 5 * 60 * 1000;
const TIMEOUT = 45000;
const LIMIT = 100;
const PROVIDERS = { github: { label: "GitHub", list: github.list }, ado: { label: "Azure DevOps", list: ado.list } };
const TYPE_COLORS = { bug: "ansi1", task: "ansi3", "user story": "ansi4", "product backlog item": "ansi4", feature: "ansi5", epic: "ansi6" };
const STATE_COLORS = { InProgress: "ansi4", Resolved: "ansi2" };

const glyph = (path, size) => svg(path).size(size).flex_none();
const mod = name => `mods/glass-tickets/${name}.svg`;
const shipped = name => `mods/workspace-chrome/${name}.svg`;

const find = (node, id) => !node || node.id === id ? node : (node.children ?? []).reduce((hit, child) => hit ?? find(child, id), null) ?? null;

// The focused pane's folder, as Files and Changes do.
function location() {
  const space = spaces().find(s => s.active), f = focused();
  const pane = f?.pane ? panes().find(p => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  return { cwd: pane?.cwd || f?.cwd || space?.folder || null, on };
}

async function repoAt({ cwd, on }) {
  const result = cwd ? await exec("git", ["remote", "get-url", "origin"], { cwd, on }) : null;
  if (result?.code !== 0) throw new Error("No Git repository with an origin remote in this folder.");
  const repo = parseRemote(result.stdout.trim());
  if (!repo) throw new Error("This repository's origin isn't on GitHub or Azure DevOps.");
  return repo;
}

export default class Tickets extends View {
  init(_props, cx) {
    this.items = [];
    this.open = null;   // the ticket shown below the list
    this.repo = null;
    this.query = "";
    this.error = null;
    this.visit = 0;
    this.input = InputState.new({ placeholder: "Filter tickets" });
    this.input.on("change", (_e, cx) => { this.query = this.input.value().trim(); cx.notify(); });
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    cx.timer.every(POLL, cx => { if (!this.loading && window()?.active !== false && this.shown()) this.load(cx, true); });
  }

  shown() {
    const root = layout(), panel = find(root, "panel");
    return !(panel && (panel.hidden || find(root, "panel-body")?.active !== "tickets"));
  }

  key() {
    const { cwd, on } = location();
    return JSON.stringify([cwd, on]);
  }

  // `force` asks the provider again; otherwise a move inside one repository keeps the list.
  load(cx, force = false) {
    const visit = ++this.visit, where = location();
    this.context = this.key();
    this.loading = true;
    // Kept until a list arrives, so a move while refreshing doesn't lose the refresh.
    if (force) this.loaded = false;
    cx.spawn(async cx => {
      let repo = null, error = null;
      try { repo = await repoAt(where); } catch (e) { error = e.message; }
      if (visit !== this.visit) return;
      if (!repo || this.repo?.provider !== repo.provider || this.repo.name !== repo.name) {
        Object.assign(this, { repo, error, items: [], open: null, loaded: false });
        cx.notify();
      }
      if (repo && !this.loaded) {
        const provider = PROVIDERS[repo.provider];
        try {
          // fetch has no timeout of its own.
          const items = await Promise.race([provider.list(repo, LIMIT),
            cx.sleep(TIMEOUT).then(() => { throw new Error(`${provider.label} isn't answering`); })]);
          if (visit !== this.visit) return;
          const open = items.find(ticket => ticket.id === this.open?.id) ?? items[0] ?? null;
          Object.assign(this, { items, open, error: null, loaded: true });
        } catch (e) {
          if (visit !== this.visit) return;
          // A failed refresh keeps what's being read.
          this.error = e.message;
        }
      }
      this.loading = false;
      cx.notify();
    });
  }

  button(t, id, label, action, child) {
    return h_flex().id(id).h(26).min_w(26).px(5).flex_none().items_center().justify_center().rounded(7).text_color(t.accent)
      .hover(s => s.bg(t.hover)).cursor_pointer().accessibility_label(label).tooltip(label)
      .on_click((_e, cx) => action(cx)).child(child);
  }

  chip(t, text, token) {
    const color = token ? t[token] : t.muted;
    return div().flex_none().max_w(240).truncate().px(6).py(1).rounded(5).border_1().border_color(color.slice(0, 7) + "55").bg(color.slice(0, 7) + "1f")
      .text_size(11).text_color(color).child(text);
  }

  header(t) {
    const from = this.repo ? `${PROVIDERS[this.repo.provider].label} · ${this.repo.name}` : this.loading ? "…" : "no repository";
    return h_flex().h(40).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(glyph(mod("ticket"), 15).text_color(t.muted))
      .child(div().flex_none().text_size(14).font_semibold().child("Tickets"))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(from))
      .child(this.button(t, "tickets-refresh", "Refresh", cx => { this.load(cx, true); cx.notify(); },
        this.loading ? glyph(shipped("spinner"), 14).spin(900) : glyph(mod("refresh"), 14)))
      .child(this.button(t, "tickets-close", "Close panel", () => run("layout.hide", { id: "panel" }), glyph(shipped("x"), 14)));
  }

  filter(t) {
    return v_flex().flex_none().p(12).border_b(1).border_color(t.border)
      .child(h_flex().id("tickets-filter").h(32).px(10).gap(9).items_center().rounded(8).border_1().border_color(this.typing ? t.accent : t.border)
        .cursor_text().on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_key_down((e, cx) => {
          if (e.key !== "escape") return;
          cx.stop_propagation();
          if (this.input.value()) { this.input.set_value(""); this.query = ""; cx.notify(); }
          else this.input.blur();
        })
        .child(glyph(shipped("search"), 14).text_color(t.dim))
        .child(Input.new(this.input).flex_1().h_full().text_size(12.5).text_color(t.foreground)));
  }

  row(t, ticket) {
    const on = this.open?.id === ticket.id;
    return v_flex().id(`ticket-${ticket.id}`).flex_none().px(10).py(7).gap(4).rounded(8).border_1().cursor_pointer()
      .border_color(on ? t.border : "#00000000").when(on, el => el.bg(t.selected)).hover(s => s.bg(t.hover))
      .on_click((_e, cx) => { this.open = ticket; cx.notify(); })
      .child(h_flex().gap(8).items_center()
        .when(Boolean(ticket.type), el => el.child(this.chip(t, ticket.type, TYPE_COLORS[ticket.type?.toLowerCase()])))
        .child(div().flex_1().min_w(0).truncate().text_size(13).child(ticket.title)))
      .child(h_flex().gap(8).text_size(11).text_color(t.dim).child(`#${ticket.id}`).child(ticket.state).child(when(ticket.updated)));
  }

  detail(t, ticket) {
    const text = (s, i) => {
      const id = `ticket-text-${ticket.id}-${i}`;
      return (s.html ? TextView.html(id, s.text) : TextView.markdown(id, s.text).raw_html(false)).selectable(true);
    };
    // The id names the ticket, so a new one starts at the top.
    return v_flex().id(`ticket-detail-${ticket.id}`).flex_1().min_h(0).p(14).gap(10).border_t(1).border_color(t.border).overflow_y_scrollbar()
      .child(h_flex().flex_none().gap(8).items_start()
        .child(div().flex_1().min_w(0).text_size(15).line_height("22px").font_semibold().child(ticket.title))
        .child(this.button(t, "ticket-browser", "Open in browser", cx => cx.open_url(ticket.url), glyph(mod("external"), 14))))
      .child(h_flex().flex_none().flex_wrap().gap(5).child(this.chip(t, `#${ticket.id}`))
        .when(Boolean(ticket.type), el => el.child(this.chip(t, ticket.type, TYPE_COLORS[ticket.type?.toLowerCase()])))
        .child(this.chip(t, ticket.state, STATE_COLORS[ticket.category]))
        .children(ticket.labels.map(label => this.chip(t, label, "ansi3"))))
      .child(v_flex().flex_none().p(14).gap(14).rounded(10).border_1().border_color(t.border).bg(t.raised.slice(0, 7) + "66").text_size(12.5).line_height("20px")
        .when(!ticket.body.length, el => el.text_color(t.dim).child("No description"))
        .children(ticket.body.map((s, i) => v_flex().gap(5).items_start()
          .when(Boolean(s.label), el => el.child(this.chip(t, s.label, "ansi4")))
          .child(div().w_full().min_w(0).child(text(s, i))))));
  }

  render(cx) {
    // Hidden, it asks for nothing: showing the panel renders it again.
    if (!checking() && this.shown() && this.key() !== this.context) this.load(cx);
    const t = theme(), list = this.items.filter(ticket => matches(ticket, this.query));
    const open = list.find(ticket => ticket.id === this.open?.id);
    const empty = this.error ?? (this.loading ? "Loading tickets…" : this.query ? `Nothing matches "${this.query}"` : "No open tickets assigned to you");
    return v_flex().id("tickets").size_full().min_h(0).overflow_hidden().text_color(t.foreground)
      .child(this.header(t)).child(this.filter(t))
      .when(Boolean(this.error) && list.length > 0, el => el.child(div().flex_none().px(14).py(6).border_b(1).border_color(t.border)
        .text_size(12).text_color(t.blocked).child(this.error ?? "")))
      .child(v_flex().id("tickets-list").flex_1().min_h(0).p(8).gap(2).overflow_y_scrollbar()
        .children(list.map(ticket => this.row(t, ticket)))
        .when(!list.length, el => el.child(div().p(8).text_size(12).text_color(t.dim).child(empty)))
        .when(this.items.length >= LIMIT, el => el.child(div().px(10).py(6).text_size(11).text_color(t.dim).child(`Showing the latest ${LIMIT}.`))))
      .when(Boolean(open), el => el.child(this.detail(t, open)));
  }
}
