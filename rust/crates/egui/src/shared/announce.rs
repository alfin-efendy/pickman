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
    said.lock().say(ctx, text.into(), role);
    ctx.request_repaint();
}

/// The same for what follows from the state of a component, and not from a press or a key. Each pass of a frame finds
/// it out anew, and only that of the last one is said: what egui throws away, nobody has seen. Whoever may call it
/// calls `will_announce` in an earlier frame.
pub(super) fn announce_at_end(ctx: &Context, text: impl Into<String>, role: Announcement) {
    let said = ctx.plugin_or_default::<Said>();
    let (window, pass) = (ctx.viewport_id(), ctx.cumulative_pass_nr());
    said.lock().at_end.push((window, pass, role, text.into()));
    ctx.request_repaint();
}

/// egui calls a plugin at the end of a pass only when it was there at its start.
pub(super) fn will_announce(ctx: &Context) {
    ctx.plugin_or_default::<Said>();
}

/// The last texts of each kind in each window. A screen reader speaks when a live region comes, so each text has
/// a node of its own, with a number that no other one gets. The nodes stay until the next text of that kind.
#[derive(Default)]
struct Said {
    count: u64,
    texts: BTreeMap<(Announcement, ViewportId), OfFrame>,
    /// What this pass says when it is the last one of its frame.
    at_end: Vec<(ViewportId, u64, Announcement, String)>,
}

impl Said {
    fn say(&mut self, ctx: &Context, text: String, role: Announcement) {
        let (window, frame) = (ctx.viewport_id(), ctx.cumulative_frame_nr());
        self.count += 1;
        let last = self.texts.entry((role, window)).or_default();
        if last.frame != frame {
            last.texts.clear();
            last.frame = frame;
        }
        last.texts.push((self.count, text));
    }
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
        let (window, pass) = (ctx.viewport_id(), ctx.cumulative_pass_nr());
        let at_end: Vec<_> = self.at_end.extract_if(.., |(of, ..)| *of == window).collect();
        let is_last = !ctx.will_discard();
        for (_, _, role, text) in at_end.into_iter().filter(|(_, of, ..)| is_last && *of == pass) {
            self.say(ctx, text, role);
        }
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
