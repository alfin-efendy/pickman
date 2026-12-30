//! The base of all panels: the stack, the keys and the scope of a trigger. What a Popover shows of it stands in
//! `popover.rs`.

use std::cell::{Cell, RefCell};

use egui::accesskit::Role;
use egui::{Id, Key, Rect, Ui, UiBuilder, pos2, vec2};
use pickman_behavior::placement::{Align, Side};
use pickman_egui::Button;
use pickman_egui::shared::{
    PanelClose, PanelFocus, PanelKind, PanelLook, PanelMotion, PanelMovements, PanelOptions, Trigger,
    TriggerScope, panel, panel_stack, remembered, use_as,
};
use pickman_egui::theme::color32;
use pickman_tokens::{Colors, Radius, Shadow, Space};

use crate::stage::{Stage, button, key_event};

/// A panel that a test opens and closes.
struct One {
    name: &'static str,
    kind: PanelKind,
    is_modal: bool,
    focus: PanelFocus,
    stays_open: bool,
    line_width: f32,
    /// Its place on the page, from left to right.
    column: f32,
    open: Cell<bool>,
    closed: RefCell<Vec<PanelClose>>,
}

impl One {
    fn new(name: &'static str, kind: PanelKind, column: f32) -> Self {
        Self {
            name,
            kind,
            is_modal: false,
            focus: if kind <= PanelKind::Panel {
                PanelFocus::FirstControl
            } else {
                PanelFocus::Stays
            },
            stays_open: false,
            line_width: 1.0,
            column,
            open: Cell::new(false),
            closed: RefCell::default(),
        }
    }

    fn show(&self, ui: &mut Ui) {
        self.show_with(ui, |_| ());
    }

    fn show_with(&self, ui: &mut Ui, inside: impl FnOnce(&mut Ui)) {
        let at = pos2(120.0 + 90.0 * self.column, 120.0);
        let place = UiBuilder::new().max_rect(Rect::from_min_size(at, vec2(80.0, 32.0)));
        ui.scope_builder(place, |ui| {
            let trigger = TriggerScope::default().show(ui, |ui| named(ui, self.name));
            self.panel(ui, trigger, inside);
        });
    }

    fn panel(&self, ui: &Ui, trigger: Option<Trigger>, inside: impl FnOnce(&mut Ui)) {
        let (colors, space) = (Colors::LIGHT, Space::BASE);
        let options = PanelOptions {
            is_open: self.open.get(),
            kind: self.kind,
            is_modal: self.is_modal,
            role: Role::Dialog,
            name: self.name,
            around: ui.unique_id(),
            trigger,
            side: Side::Bottom,
            align: Align::Start,
            focus: self.focus,
            toggles: false,
            stays_open: self.stays_open,
            closes_with_tab: true,
            look: PanelLook {
                fill: colors.background,
                line: colors.border,
                line_width: self.line_width,
                shadow: Shadow::BASE.panel,
                radius: Radius::BASE.panel,
                padding: vec2(space.s8, space.s8),
                max_width: 200.0,
                offset: space.s8,
                edge_distance: space.s8,
            },
            // It is there at once.
            motion: PanelMotion {
                opens: PanelMovements::default(),
                closes: PanelMovements::default(),
            },
        };
        let answer = panel(ui.ctx(), Id::unique(self.name), &options, |ui| {
            named(ui, &format!("in {}", self.name));
            inside(ui);
        });
        assert_eq!(answer.inner.is_some(), self.open.get());
        if let Some(how) = answer.closes {
            self.closed.borrow_mut().push(how);
            self.open.set(self.stays_open);
        }
    }
}

fn named(ui: &mut Ui, name: &str) {
    use_as(ui, name, |ui| Button::new(name).show(ui));
}

fn stack(stage: &Stage<'_>) -> Vec<Id> {
    let panels = panel_stack(&stage.ctx).panels.into_iter();
    panels.map(|panel| panel.id).collect()
}

/// The panels in the order in which egui paints them.
fn painted(stage: &Stage<'_>) -> Vec<Id> {
    let open = stack(stage);
    stage.ctx.memory(|memory| {
        let layers = memory.layer_ids().map(|layer| layer.id);
        layers.filter(|layer| open.contains(layer)).collect()
    })
}

#[test]
fn from_the_bottom_to_the_top_stand_dialogs_other_panels_tooltips_and_toasts() {
    let all = [
        One::new("toast", PanelKind::Toast, 0.0),
        One::new("menu", PanelKind::Panel, 1.0),
        One::new("tooltip", PanelKind::Tooltip, 2.0),
        One::new("dialog", PanelKind::Dialog, 3.0),
        One::new("popover", PanelKind::Panel, 4.0),
    ];
    let mut stage = Stage::open(|ui| all.iter().for_each(|one| one.show(ui)));
    // The Dialog comes last, and stands below the others all the same.
    for name in ["toast", "tooltip", "popover", "menu", "dialog"] {
        let one = all.iter().find(|one| one.name == name).expect("a panel");
        one.open.set(true);
        stage.rest();
        assert_eq!(painted(&stage), stack(&stage), "behind {name}");
    }
    let wanted = ["dialog", "popover", "menu", "tooltip", "toast"].map(Id::unique);
    assert_eq!(stack(&stage), wanted);
    let top = panel_stack(&stage.ctx).top();
    assert_eq!(top.map(|top| top.kind), Some(PanelKind::Toast));

    // One that is opened again stands above its like.
    let popover = &all[4];
    popover.open.set(false);
    stage.rest();
    popover.open.set(true);
    stage.rest();
    let wanted = ["dialog", "menu", "popover", "tooltip", "toast"].map(Id::unique);
    assert_eq!(stack(&stage), wanted);
    assert_eq!(painted(&stage), wanted);
}

#[test]
fn a_panel_has_the_line_that_its_component_gives_it() {
    for width in [1.0, 3.0] {
        let one = One {
            line_width: width,
            ..One::new("one", PanelKind::Panel, 0.0)
        };
        one.open.set(true);
        let mut stage = Stage::open(|ui| one.show(ui));
        stage.rest();
        let line = stage.line(color32(Colors::LIGHT.border));
        assert_eq!(line.expect("a line").line.width, width);
    }
}

#[test]
fn a_panel_stands_above_the_one_that_it_was_opened_from() {
    let menu = One::new("menu", PanelKind::Panel, 0.0);
    let other = One::new("other", PanelKind::Panel, 1.0);
    let dialog = One {
        is_modal: true,
        ..One::new("dialog", PanelKind::Dialog, 0.0)
    };
    let mut stage = Stage::open(|ui| {
        menu.show_with(ui, |ui| {
            let trigger = TriggerScope::default().show(ui, |ui| named(ui, "ask"));
            dialog.panel(ui, trigger, |_| ());
        });
        other.show(ui);
    });
    for one in [&other, &menu, &dialog] {
        one.open.set(true);
        stage.rest();
    }
    assert_eq!(stack(&stage), ["other", "menu", "dialog"].map(Id::unique));
    assert_eq!(painted(&stage), stack(&stage));
    assert!(panel_stack(&stage.ctx).has_modal());
    dialog.open.set(false);
    stage.rest();
    assert!(!panel_stack(&stage.ctx).has_modal());
}

#[test]
fn escape_closes_one_panel_for_each_time_it_goes_down() {
    let one = One::new("one", PanelKind::Panel, 0.0);
    let two = One::new("two", PanelKind::Panel, 1.0);
    let heard = Cell::new(0);
    let mut stage = Stage::open(|ui| {
        one.show(ui);
        two.show(ui);
        heard.set(heard.get() + u32::from(ui.input(|input| input.key_pressed(Key::Escape))));
    });
    let open = |stage: &mut Stage<'_>| {
        for panel in [&one, &two] {
            panel.open.set(true);
            stage.rest();
        }
    };
    open(&mut stage);
    // While it is held down it repeats.
    stage.frame(0.0, vec![key_event(Key::Escape, true, false)]);
    for _ in 0..3 {
        stage.frame(30.0, vec![key_event(Key::Escape, true, true)]);
    }
    stage.frame(0.0, vec![key_event(Key::Escape, false, false)]);
    assert_eq!((one.open.get(), two.open.get()), (true, false));

    open(&mut stage);
    // A slow frame holds both.
    let twice = [true, false, true, false].map(|is_down| key_event(Key::Escape, is_down, false));
    stage.frame(200.0, twice.into());
    assert_eq!((one.open.get(), two.open.get()), (false, false));
    assert_eq!(*one.closed.borrow(), [PanelClose::Escape]);
    stage.rest();

    let before = heard.get();
    stage.key(Key::Escape);
    assert_eq!(
        heard.get(),
        before + 1,
        "without a panel the application hears it"
    );
    open(&mut stage);
    stage.key(Key::Escape);
    assert_eq!(heard.get(), before + 1, "and with one it does not");
}

#[test]
fn a_toast_and_a_tooltip_do_not_stand_in_the_way_of_a_press_outside() {
    let menu = One::new("menu", PanelKind::Panel, 0.0);
    let tooltip = One::new("tooltip", PanelKind::Tooltip, 2.0);
    let toast = One::new("toast", PanelKind::Toast, 4.0);
    let all = [&menu, &tooltip, &toast];
    let mut stage = Stage::open(|ui| all.iter().for_each(|one| one.show(ui)));
    all.iter().for_each(|one| one.open.set(true));
    stage.rest();
    stage.click(stage.part("in toast.control").center());
    assert_eq!(*menu.closed.borrow(), [PanelClose::Outside]);
    assert!(tooltip.open.get() && toast.open.get());
    // Escape hides the Tooltip, and not the Toast.
    stage.key(Key::Escape);
    stage.key(Key::Escape);
    assert_eq!(*tooltip.closed.borrow(), [PanelClose::Escape]);
    assert!(toast.open.get());
}

#[test]
fn a_panel_that_takes_no_focus_leaves_it_where_it_is() {
    let tooltip = One::new("tooltip", PanelKind::Tooltip, 0.0);
    let mut stage = Stage::open(|ui| tooltip.show(ui));
    stage.key(Key::Tab);
    assert_eq!(stage.focus().as_deref(), Some("tooltip.control"));
    tooltip.open.set(true);
    stage.rest();
    assert_eq!(stage.focus().as_deref(), Some("tooltip.control"));
    stage.key(Key::Escape);
    assert_eq!(stage.focus().as_deref(), Some("tooltip.control"));
    assert_eq!(*tooltip.closed.borrow(), [PanelClose::Escape]);
}

#[test]
fn the_component_says_which_control_gets_the_focus_first() {
    let wanted = Id::unique("wanted");
    let is_there = Cell::new(true);
    let one = One {
        focus: PanelFocus::On(wanted),
        ..One::new("one", PanelKind::Dialog, 0.0)
    };
    let mut stage = Stage::open(|ui| {
        one.show_with(ui, |ui| {
            named(ui, "second");
            if is_there.get() {
                use_as(ui, "wanted", |ui| Button::new("Wanted").id(wanted).show(ui));
            }
        });
    });
    for (there, name) in [(true, "wanted.control"), (false, "in one.control")] {
        is_there.set(there);
        one.open.set(true);
        stage.rest();
        assert_eq!(stage.focus().as_deref(), Some(name));
        one.open.set(false);
        stage.wait(400.0);
        assert_eq!(stage.focus().as_deref(), Some("one.control"));
    }
}

#[test]
fn a_control_tells_every_scope_that_it_stands_in() {
    let told = RefCell::new(None);
    let mut stage = Stage::open(|ui| {
        assert!(TriggerScope::of(ui).is_none());
        let mut inner = None;
        // As a Tooltip around the trigger of a Popover.
        let outer = TriggerScope::new(None).show(ui, |ui| {
            inner = TriggerScope::new(Some(true)).show(ui, |ui| {
                let scope = TriggerScope::of(ui).expect("a scope");
                assert_eq!(scope.expanded, Some(true));
                named(ui, "first");
                named(ui, "second");
            });
        });
        assert_eq!(outer, inner);
        *told.borrow_mut() = told.take().or(outer.filter(|trigger| trigger.fires));
    });
    let first = stage.part("first.control");
    // Of several controls the first one is the trigger.
    stage.click(stage.part("second.control").center());
    assert_eq!(*told.borrow(), None);
    stage.click(first.center());
    let trigger = told.borrow().expect("a press");
    assert!(trigger.states.hover);
    assert_eq!(trigger.place, first);
    assert_eq!(trigger.control, Some(stage.id_of("first.control")));
    assert_eq!(stage.node_of("first.control").is_expanded(), Some(true));
}

#[test]
fn nothing_stays_behind_when_a_panel_is_gone() {
    let one = One::new("one", PanelKind::Panel, 0.0);
    let mut stage = Stage::open(|ui| one.show(ui));
    let before = remembered(&stage.ctx);
    one.open.set(true);
    stage.rest();
    assert!(remembered(&stage.ctx) > before);
    one.open.set(false);
    stage.wait(400.0);
    assert_eq!(remembered(&stage.ctx), before);
}

/// As an Alert Dialog behind a press beside it.
#[test]
fn a_panel_that_says_it_stays_open_never_leaves_the_stack_and_shields_what_is_below() {
    let below = One::new("below", PanelKind::Dialog, 0.0);
    let one = One {
        is_modal: true,
        stays_open: true,
        ..One::new("one", PanelKind::Dialog, 2.0)
    };
    let mut stage = Stage::open(|ui| [&below, &one].iter().for_each(|one| one.show(ui)));
    for panel in [&below, &one] {
        panel.open.set(true);
        stage.rest();
    }
    let inside = stage.part("in one.control").center();
    let nowhere = pos2(120.0, 450.0);
    let ways = [
        vec![key_event(Key::Escape, true, false)],
        vec![button(nowhere, true), button(nowhere, false)],
    ];
    for events in ways {
        stage.frame(16.0, events);
        assert_eq!(stack(&stage), ["below", "one"].map(Id::unique));
        assert!(panel_stack(&stage.ctx).has_modal());
        assert_eq!(
            stage.ctx.layer_id_at(inside).map(|layer| layer.id),
            Some(Id::unique("one"))
        );
    }
    assert_eq!(*one.closed.borrow(), [PanelClose::Escape, PanelClose::Outside]);
    assert!(below.closed.borrow().is_empty());
}
