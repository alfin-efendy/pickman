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

/// Has a screen reader say a text by itself, once. It is called once, and not in every frame. Several of one role
/// in one frame are all said, in their order.
pub fn announce(ctx: &Context, text: impl Into<String>, role: Announcement) {
    let said = ctx.plugin_or_default::<Said>();
    let (window, frame) = (ctx.viewport_id(), ctx.cumulative_frame_nr());
    let mut said = said.lock();
    said.count += 1;
    let new = (said.count, text.into());
    let last = said.texts.entry((role, window)).or_default();
    if last.frame != frame {
        last.texts.clear();
        last.frame = frame;
    }
    last.texts.push(new);
    drop(said);
    ctx.request_repaint();
}

/// The last texts of each kind in each window. A screen reader speaks when a live region comes, so each text has
/// a node of its own, with a number that no other one gets. The nodes stay until the next text of that kind.
#[derive(Default)]
struct Said {
    count: u64,
    texts: BTreeMap<(Announcement, ViewportId), OfFrame>,
}

/// What was said in one frame.
#[derive(Default)]
struct OfFrame {
    frame: u64,
    texts: Vec<(u64, String)>,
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
        for ((kind, window), last) in &self.texts {
            if *window != ctx.viewport_id() {
                continue;
            }
            let (role, live) = match kind {
                Announcement::Status => (Role::Status, Live::Polite),
                Announcement::Alert => (Role::Alert, Live::Assertive),
            };
            for (number, text) in &last.texts {
                ctx.accesskit_node_builder(Id::unique(("pickman announcement", number)), |node| {
                    node.set_role(role);
                    node.set_live(live);
                    node.set_label(text.as_str());
                });
            }
        }
    }
}
