//! What a screen reader gets, in the words of the contracts. The two tables stand in section 8 of
//! `docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md`.

use std::collections::BTreeSet;

use eframe::egui::Id;
use eframe::egui::accesskit::{Live, NodeId, Role, Toggled};
use egui_kittest::Harness;
use egui_kittest::kittest::{AccessKitNode, NodeT as _};
use pickman_egui::shared::{Part, drawn};
use serde_json::{Value as Json, json};

/// One node of the tree for screen readers.
#[derive(Clone, Copy)]
pub struct Access<'a>(AccessKitNode<'a>);

impl Access<'_> {
    fn id(&self) -> NodeId {
        self.0.locate().0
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
            Role::GenericContainer
            | Role::Label
            | Role::Pane
            | Role::TextRun
            | Role::Unknown
            | Role::Window => "none",
            other => return format!("{other:?}"),
        };
        role.to_owned()
    }

    /// The accessible name. Plain text has it as its value.
    fn name(&self) -> Option<String> {
        if self.0.label_comes_from_value() {
            self.0.value()
        } else {
            self.0.label()
        }
    }

    /// A key of `access` in a case, or null when a screen reader gets nothing of it.
    pub fn read(&self, key: &str) -> Json {
        let node = &self.0;
        let role = self.role();
        let toggled = node.toggled();
        let on = toggled.map(|toggled| toggled == Toggled::True);
        match key {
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
            _ => panic!("{key} is no key of access"),
        }
    }
}

/// Every node that a screen reader gets, from the outside to the inside, without those below `left_out`.
fn nodes<'a, State>(window: &'a Harness<'_, State>, left_out: &BTreeSet<NodeId>) -> Vec<Access<'a>> {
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
fn nodes_of_component<'a, State>(window: &'a Harness<'_, State>) -> Vec<Access<'a>> {
    let drawn = drawn(&window.ctx);
    let of_others = drawn.parts.iter().filter(|part| {
        let name = part.name.split('/').next();
        name.is_some_and(|name| name.contains('.'))
    });
    let ids = of_others.map(|part| part.id).chain(drawn.others);
    nodes(window, &ids.map(|id| id.accesskit_id()).collect())
}

/// The node that stands for the component: the first with one of these roles, else the first with any
/// role, else the first text.
pub fn of_component<'a, State>(window: &'a Harness<'_, State>, roles: &[&str]) -> Option<Access<'a>> {
    let nodes = nodes_of_component(window);
    let speaks = |node: &&Access| node.role() != "none" || node.name().is_some();
    let find = |is_wanted: &dyn Fn(&&Access) -> bool| nodes.iter().filter(speaks).find(is_wanted);
    find(&|node| roles.contains(&node.role().as_str()))
        .or_else(|| find(&|node| node.role() != "none"))
        .or_else(|| find(&|_| true))
        .copied()
}

/// The node of a part, or nothing when a screen reader does not get it.
pub fn of_part<'a, State>(window: &'a Harness<'_, State>, part: &Part) -> Option<Access<'a>> {
    with_id(window, part.id)
}

fn with_id<'a, State>(window: &'a Harness<'_, State>, id: Id) -> Option<Access<'a>> {
    let nodes = nodes(window, &BTreeSet::new());
    nodes.into_iter().find(|node| node.id() == id.accesskit_id())
}

/// The text that is selected in a control.
pub fn selection<State>(window: &Harness<'_, State>, id: Id) -> Option<String> {
    let node = with_id(window, id)?.0;
    node.text_selection().map(|range| range.text())
}

/// What the component announces by itself when it changes: the text of each node that is live, or stands
/// in one that is.
pub fn live<State>(window: &Harness<'_, State>) -> Vec<(NodeId, String)> {
    let live = nodes_of_component(window).into_iter().filter_map(|node| {
        let is_live = node.0.live() != Live::Off;
        let text = node.name().filter(|text| is_live && !text.is_empty())?;
        Some((node.id(), text))
    });
    live.collect()
}
