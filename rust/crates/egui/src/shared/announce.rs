//! A text that a screen reader says by itself, although nothing of it is drawn.

use std::collections::BTreeMap;

use egui::accesskit::{Live, Role};
use egui::{Context, Id, Plugin, Ui, ViewportId};

/// How urgent an announcement is.
#[derive(Clone, Copy, Debug, Eq, Hash, Ord, PartialEq, PartialOrd)]
pub enum Announcement {
    /// It waits until the screen reader has finished.
    Status,
    /// It interrupts.
    Alert,
}

/// Has a screen reader say a text by itself, once. It is called once, and not in every frame.
pub fn announce(ctx: &Context, text: impl Into<String>, role: Announcement) {
    let said = ctx.plugin_or_default::<Said>();
    let key = (role, ctx.viewport_id());
    said.lock().texts.insert(key, text.into());
    ctx.request_repaint();
}

/// The last text of each kind in each window. Its node stays, as a live region of the web does: a screen reader
/// speaks when the text in it changes.
#[derive(Default)]
struct Said {
    texts: BTreeMap<(Announcement, ViewportId), String>,
}

impl Plugin for Said {
    fn debug_name(&self) -> &'static str {
        "pickman announcements"
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        ctx.input(|input| {
            self.texts
                .retain(|(_, window), _| input.raw.viewports.contains_key(window));
        });
        for ((kind, window), text) in &self.texts {
            if *window != ctx.viewport_id() {
                continue;
            }
            let (role, live) = match kind {
                Announcement::Status => (Role::Status, Live::Polite),
                Announcement::Alert => (Role::Alert, Live::Assertive),
            };
            ctx.accesskit_node_builder(Id::unique(("pickman announcement", *kind)), |node| {
                node.set_role(role);
                node.set_live(live);
                node.set_label(text.as_str());
            });
        }
    }
}
