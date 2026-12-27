//! What a screen reader gets, in the words of the contracts. The two tables stand in section 8 of
//! `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md`.

use core::iter;
use std::collections::BTreeSet;

use eframe::egui::accesskit::{Live, NodeId, Role, Toggled};
use eframe::egui::{Id, Rect, pos2};
use egui_kittest::kittest::{AccessKitNode, NodeT as _};
use pickman_egui::shared::{Part, drawn};
use serde_json::{Value as Json, json};

use super::contract::Contract;
use super::stage::Window;

/// One node of the tree for screen readers.
#[derive(Clone, Copy)]
pub struct Access<'a>(AccessKitNode<'a>);

impl Access<'_> {
    pub fn id(&self) -> NodeId {
        self.0.locate().0
    }

    /// The node around it.
    pub fn parent(&self) -> Option<Self> {
        self.0.parent().map(Access)
    }

    /// Its role, and `none` when it only holds others or is plain text. A role that no contract knows
    /// is called as AccessKit calls it.
    pub fn role(&self) -> String {
        let role = match self.0.role() {
            Role::Button => "button",
            Role::Link => "link",
            Role::Switch => "switch",
            Role::CheckBox => "checkbox",
            Role::RadioButton => "radio",
            Role::RadioGroup => "radiogroup",
            Role::Group => "group",
            Role::TabList => "tablist",
            Role::Tab => "tab",
            Role::TabPanel => "tabpanel",
            Role::TextInput | Role::MultilineTextInput | Role::PasswordInput => "textbox",
            Role::ComboBox | Role::EditableComboBox => "combobox",
            Role::ListBox => "listbox",
            Role::ListBoxOption => "option",
            Role::Dialog => "dialog",
            Role::AlertDialog => "alertdialog",
            Role::Menu => "menu",
            Role::MenuItem => "menuitem",
            Role::MenuItemCheckBox => "menuitemcheckbox",
            Role::MenuItemRadio => "menuitemradio",
            Role::Tooltip => "tooltip",
            Role::Status => "status",
            Role::Alert => "alert",
            Role::Splitter => "separator",
            Role::Heading => "heading",
            Role::GenericContainer | Role::Label | Role::TextRun | Role::Unknown => "none",
            other => return format!("{other:?}"),
        };
        role.to_owned()
    }

    /// Whether text is typed in it. Such a field shows a piece of a long text and follows the caret.
    pub fn is_field(&self) -> bool {
        let role = self.0.role();
        self.role() == "textbox" || role == Role::EditableComboBox
    }

    /// Where it stands, in points of the window.
    pub fn place(&self, window: &Window) -> Option<Rect> {
        let place = self.0.bounding_box()?;
        let corner = |x: f64, y: f64| pos2(x as f32, y as f32);
        let pixels = Rect::from_min_max(corner(place.x0, place.y0), corner(place.x1, place.y1));
        Some(pixels / window.ctx.pixels_per_point())
    }

    /// The accessible name. Plain text has it as its value.
    pub fn name(&self) -> Option<String> {
        if self.0.label_comes_from_value() {
            self.0.value()
        } else {
            self.0.label()
        }
    }

    /// A key of `access` in a case, with null when a screen reader gets nothing of it. None for a key
    /// that the runner does not know.
    pub fn read(&self, key: &str) -> Option<Json> {
        let node = &self.0;
        let role = self.role();
        let toggled = node.toggled();
        let on = toggled.map(|toggled| toggled == Toggled::True);
        Some(match key {
            "role" => json!(role),
            "name" => json!(self.name()),
            "description" => json!(node.description()),
            "value" if node.label_comes_from_value() => Json::Null,
            "value" => json!(node.value()),
            "level" => json!(node.level()),
            // AccessKit has one state for what is on. On a button it means pressed.
            "checked" => json!(on.filter(|_| role != "button")),
            "pressed" => json!(on.filter(|_| role == "button")),
            "mixed" => json!(toggled.map(|toggled| toggled == Toggled::Mixed)),
            "selected" => json!(node.is_selected()),
            "expanded" => json!(node.data().is_expanded()),
            // These four are said only while they hold.
            "disabled" => json!(node.is_disabled()),
            "busy" => json!(node.is_busy()),
            "invalid" => json!(node.data().invalid().is_some()),
            "required" => json!(node.is_required()),
            _ => return None,
        })
    }
}

/// Every node that a screen reader gets.
pub fn all(window: &Window) -> Vec<Access<'_>> {
    nodes(window, &BTreeSet::new())
}

/// Every node that a screen reader gets, from the outside to the inside, without those below `left_out`.
fn nodes<'a>(window: &'a Window, left_out: &BTreeSet<NodeId>) -> Vec<Access<'a>> {
    fn visit<'a>(node: AccessKitNode<'a>, left_out: &BTreeSet<NodeId>, nodes: &mut Vec<Access<'a>>) {
        let access = Access(node);
        if node.is_hidden() || left_out.contains(&access.id()) {
            return;
        }
        nodes.push(access);
        for child in node.children() {
            visit(child, left_out, nodes);
        }
    }
    let mut found = Vec::new();
    visit(window.root().accesskit_node(), left_out, &mut found);
    found
}

/// The nodes of the component under test. What stands in `use_as` belongs to another one, and so does a
/// part of it that has a layer of its own.
fn nodes_of_component(window: &Window) -> Vec<Access<'_>> {
    let drawn = drawn(&window.ctx);
    let of_others = drawn.parts.iter().filter(|part| kind(part).contains('.'));
    let ids = of_others.map(|part| part.id).chain(drawn.others.iter().copied());
    let mut nodes = nodes(window, &ids.map(|id| id.accesskit_id()).collect());
    // The window and what the harness puts around the component have roles of their own.
    let around = window.state().around.map(|id| id.accesskit_id());
    let innermost = nodes.iter().find(|node| Some(node.id()) == around).copied();
    let around = iter::successors(innermost, Access::parent);
    let around: BTreeSet<_> = around.map(|node| node.id()).collect();
    nodes.retain(|node| !around.contains(&node.id()));
    nodes
}

/// The name of a part without its entry: `row` of `row/large`.
fn kind(part: &Part) -> &str {
    part.name.split('/').next().unwrap_or_default()
}

/// The node that stands for the component: the first with the role that the case expects, or without
/// one the first with a role of the contract, else the first with any role, else the first text. It is
/// never a part that has a role of its own in the contract, such as the title of a Card.
pub fn of_component<'a>(window: &'a Window, contract: &Contract, role: Option<&str>) -> Option<Access<'a>> {
    let own = contract.parts_with_a_role();
    let parts = drawn(&window.ctx).parts.into_iter();
    let parts = parts.filter(|part| own.contains(&kind(part)));
    let of_parts: BTreeSet<_> = parts.map(|part| part.id.accesskit_id()).collect();
    let mut nodes = nodes_of_component(window);
    nodes.retain(|node| !of_parts.contains(&node.id()));
    let speaks = |node: &&Access| node.role() != "none" || node.name().is_some();
    let find = |is_wanted: &dyn Fn(&&Access) -> bool| nodes.iter().filter(speaks).find(is_wanted);
    let with_a_role = || find(&|node| node.role() != "none");
    let wanted = role.map_or_else(|| contract.roles(), |role| vec![role]);
    // A text inside does not make a component one without a role.
    let found = if wanted == ["none"] {
        with_a_role()
    } else {
        find(&|node| wanted.contains(&node.role().as_str())).or_else(with_a_role)
    };
    found.or_else(|| find(&|node| node.role() == "none")).copied()
}

/// The node of a part, or nothing when a screen reader does not get it.
pub fn of_part<'a>(window: &'a Window, part: &Part) -> Option<Access<'a>> {
    with_id(window, part.id)
}

fn with_id(window: &Window, id: Id) -> Option<Access<'_>> {
    all(window)
        .into_iter()
        .find(|node| node.id() == id.accesskit_id())
}

/// The text that is selected in a control.
pub fn selection(window: &Window, id: Id) -> Option<String> {
    let node = with_id(window, id)?.0;
    node.text_selection().map(|range| range.text())
}

/// What the component announces by itself when it changes: the text of each node that is live, or stands
/// in one that is.
pub fn live(window: &Window) -> Vec<(NodeId, String)> {
    let live = nodes_of_component(window).into_iter().filter_map(|node| {
        let is_live = node.0.live() != Live::Off;
        let text = node.name().filter(|text| is_live && !text.is_empty())?;
        Some((node.id(), text))
    });
    live.collect()
}
