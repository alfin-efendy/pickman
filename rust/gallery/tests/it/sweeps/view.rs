//! What a frame of an example shows: its texts, and in which panel each text, node and part stands. egui
//! hands over what it paints in one list, so a plugin notes the layers at the end of each frame.

use core::{iter, mem};
use std::collections::{BTreeMap, BTreeSet};

use eframe::egui::accesskit::NodeId;
use eframe::egui::epaint::ClippedShape;
use eframe::egui::{Context, LayerId, Order, Plugin, Pos2, Rect, Ui, Vec2, WidgetRect};
use pickman_egui::shared::Part;

use super::size::{NEAR, begins};
use super::wheel::{Hidden, edge, is_past, nearest, ways};
use crate::runner::access::{self, Access};
use crate::runner::stage::{Stage, Window};
use crate::window::{Text, texts, texts_in};

/// The layers of the last frame.
#[derive(Clone, Default)]
struct Layers {
    /// Each with the panel that it belongs to, or the page. A layer that a part is moved in has no place of
    /// its own, and belongs to the one that it was made for. None when egui does not know which.
    panels: Vec<(LayerId, Option<LayerId>)>,
    /// What is painted, each with its layer.
    shapes: Vec<(LayerId, ClippedShape)>,
}

impl Plugin for Layers {
    fn debug_name(&self) -> &'static str {
        "layers of the sweeps"
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        let of_widgets: Vec<_> = ctx.viewport(|viewport| viewport.this_pass.widgets.layer_ids().collect());
        self.panels = ctx.memory(|memory| {
            let areas = memory.areas();
            let panel = |layer| {
                let mut around = iter::successors(Some(layer), |layer| areas.parent_layer(*layer));
                around.find(|layer| memory.area_rect(layer.id).is_some())
            };
            let mut layers: Vec<_> = memory.layer_ids().collect();
            let others = of_widgets.into_iter().filter(|other| !layers.contains(other));
            let others: Vec<_> = others.collect();
            layers.extend(others);
            layers.into_iter().map(|layer| (layer, panel(layer))).collect()
        });
        self.shapes.clear();
        for (layer, _) in &self.panels {
            let to_window = ctx.layer_transform_to_global(*layer).unwrap_or_default();
            ctx.graphics(|graphics| {
                let shapes = graphics
                    .get(*layer)
                    .into_iter()
                    .flat_map(|list| list.all_entries());
                for shape in shapes {
                    let mut shape = shape.clone();
                    shape.transform(to_window);
                    self.shapes.push((*layer, shape));
                }
            });
        }
    }
}

/// From now on, the layers of the texts are noted.
pub fn note_layers(ctx: &Context) {
    ctx.add_plugin(Layers::default());
}

/// Whatever has a place in egui, by its node.
pub fn widgets(stage: &Stage) -> BTreeMap<NodeId, WidgetRect> {
    stage.window.ctx.viewport(|viewport| {
        let layers = viewport.prev_pass.widgets.layers();
        let widgets = layers.flat_map(|(_, widgets)| widgets);
        widgets
            .map(|widget| (widget.id.accesskit_id(), *widget))
            .collect()
    })
}

/// The last frame of a stage whose layers are noted.
pub struct View<'a> {
    pub window: &'a Window,
    /// Every text that is not transparent, also one that something cuts.
    pub texts: Vec<Text>,
    layers: Layers,
    /// Every text with its layer.
    layered: Vec<(LayerId, Text)>,
    /// Whatever has a place in egui, by its node.
    widgets: BTreeMap<NodeId, WidgetRect>,
    without_page: bool,
}

impl<'a> View<'a> {
    pub fn new(stage: &'a Stage) -> Self {
        let window = &stage.window;
        let mut texts = texts(window);
        texts.retain(|text| text.opacity > 0.0 && !text.text.trim().is_empty());
        let layers = window.ctx.plugin_opt::<Layers>();
        let layers = layers.map_or_else(Layers::default, |layers| layers.lock().clone());
        let layered = layers.shapes.iter();
        let layered =
            layered.flat_map(|(layer, shape)| texts_in([shape]).into_iter().map(|text| (*layer, text)));
        let layered = layered.collect();
        Self {
            window,
            texts,
            layers,
            layered,
            widgets: widgets(stage),
            without_page: false,
        }
    }

    /// The same without the page: only what stands in the panels above it.
    pub fn of_panels(stage: &'a Stage) -> Self {
        let mut view = Self::new(stage);
        let texts = mem::take(&mut view.texts).into_iter();
        view.texts = texts
            .filter(|text| view.layer_of(text).is_some_and(|layer| view.is_above_page(layer)))
            .collect();
        view.without_page = true;
        view
    }

    /// What is painted above the page, each with the panel that it belongs to.
    pub fn shapes_of_panels(&self) -> impl Iterator<Item = (LayerId, &ClippedShape)> {
        let shapes = self.layers.shapes.iter();
        shapes
            .filter(|(layer, _)| self.is_above_page(*layer))
            .map(|(layer, shape)| (self.panel_of(*layer).unwrap_or(*layer), shape))
    }

    /// Whether a layer stands above the page. Of one that nobody knows, its order tells.
    fn is_above_page(&self, layer: LayerId) -> bool {
        self.panel_of(layer).unwrap_or(layer).order != Order::Background
    }

    /// Whether a text and a node stand in the same panel, or both on the page.
    pub fn is_beside_node(&self, text: &Text, node: &Access<'_>) -> bool {
        // What egui knows no place of stands where the node around it does.
        let mut around = iter::successors(Some(*node), Access::parent);
        self.is_beside(text, around.find_map(|node| self.widgets.get(&node.id())))
    }

    /// The same for a part.
    pub fn is_beside_part(&self, text: &Text, part: &Part) -> bool {
        self.is_beside(text, self.widgets.get(&part.id.accesskit_id()))
    }

    /// When nobody knows where one of the two stands, they may stand together.
    fn is_beside(&self, text: &Text, widget: Option<&WidgetRect>) -> bool {
        let of_text = self.layer_of(text).and_then(|layer| self.panel_of(layer));
        let of_widget = widget.and_then(|widget| self.panel_of(widget.layer_id));
        of_text.is_none() || of_widget.is_none() || of_text == of_widget
    }

    fn panel_of(&self, layer: LayerId) -> Option<LayerId> {
        let mut panels = self.layers.panels.iter();
        panels.find(|(known, _)| *known == layer)?.1
    }

    fn layer_of(&self, text: &Text) -> Option<LayerId> {
        let mut texts = self.layered.iter();
        let found = texts.find(|(_, known)| {
            known.text == text.text && known.place == text.place && known.clip == text.clip
        });
        found.map(|(layer, _)| *layer)
    }

    /// A text with the ways that it has to go.
    pub fn hidden_text(&self, text: &Text, ways: Vec<Vec2>) -> Hidden {
        Hidden {
            text: text.text.clone(),
            place: text.letters,
            clip: text.clip,
            anchor: self.anchor_of(text, &ways),
            ways,
            is_painted: true,
        }
    }

    /// The innermost widget that a text begins in, and that the same edges hide: it moves in the same list.
    fn anchor_of(&self, text: &Text, ways: &[Vec2]) -> Option<(NodeId, Pos2)> {
        let begins = begins(text);
        let is_near = |one: Pos2, other: Pos2| one.distance(other) <= NEAR;
        let widgets = self.widgets.iter().filter_map(|(node, widget)| {
            let (place, clip) = self.place_of(*node)?;
            let is_around = place.is_positive()
                && place.expand(NEAR).contains(begins)
                && is_near(nearest(clip, begins), nearest(text.clip, begins))
                && ways.iter().all(|way| {
                    !is_past(place, clip, *way) && (edge(clip, *way) - edge(text.clip, *way)).abs() <= NEAR
                })
                && self.is_beside(text, Some(widget));
            is_around.then_some((*node, place))
        });
        let innermost = widgets.max_by_key(|(node, _)| self.depth(*node));
        innermost.map(|(node, place)| (node, place.min))
    }

    /// How many others a widget stands in.
    fn depth(&self, node: NodeId) -> usize {
        let around = |node: &NodeId| Some(self.widgets.get(node)?.parent_id.accesskit_id());
        let mut seen = BTreeSet::new();
        // The outermost one may name itself.
        iter::successors(Some(node), around)
            .take_while(|node| seen.insert(*node))
            .count()
    }

    /// The nodes that are hidden as a whole. egui paints no Label there, so no text of theirs is found.
    pub fn hidden_nodes(&self) -> Vec<Hidden> {
        let nodes = access::all(self.window).into_iter();
        let hidden = nodes.filter_map(|node| {
            let text = node.name().filter(|name| !name.trim().is_empty())?;
            let (place, clip) = self.place_of(node.id())?;
            if self.without_page && !self.is_above_page(self.widgets[&node.id()].layer_id) {
                return None;
            }
            // What has no size is only announced.
            if !place.is_finite() || !place.is_positive() || clip.is_positive() {
                return None;
            }
            if self.texts_of(&text, place).next().is_some() {
                return None;
            }
            let mut ways = ways(place, clip);
            if node.role() != "none" {
                // A control may be larger than what is drawn of it, so only the way to it counts.
                let is_out = |way: &Vec2| if way.x == 0.0 { clip.height() } else { clip.width() } <= 0.0;
                ways.retain(is_out);
            }
            Some(Hidden {
                text,
                place,
                clip,
                ways,
                anchor: Some((node.id(), place.min)),
                is_painted: false,
            })
        });
        hidden.collect()
    }

    /// Whether the wheel has brought something into view since then, or past it.
    pub fn has_brought(&self, hidden: &Hidden) -> bool {
        let Some((anchor, from)) = hidden.anchor else {
            return false;
        };
        let Some((around, clip)) = self.place_of(anchor) else {
            return false;
        };
        let place = hidden.place.translate(around.min - from);
        if hidden.ways.iter().all(|way| is_past(place, clip, *way)) {
            return true;
        }
        if hidden.is_painted {
            return false;
        }
        // The last control of a list cannot come as a whole when it is larger than what is drawn of it.
        let mut texts = self.texts_of(&hidden.text, place).peekable();
        if texts.peek().is_none() {
            return clip.is_positive() && clip.contains(place.center());
        }
        texts.any(|text| ways(text.letters, text.clip).is_empty())
    }

    /// Where a node stands, and the piece of it that can be seen, without a size when nothing can.
    fn place_of(&self, node: NodeId) -> Option<(Rect, Rect)> {
        let widget = self.widgets.get(&node)?;
        let to_window = self.window.ctx.layer_transform_to_global(widget.layer_id);
        let to_window = to_window.unwrap_or_default();
        Some((to_window * widget.rect, to_window * widget.interact_rect))
    }

    fn texts_of(&self, name: &str, place: Rect) -> impl Iterator<Item = &Text> {
        let place = place.expand(NEAR);
        let texts = self.texts.iter();
        texts.filter(move |text| text.text == name && place.contains(text.place.center()))
    }
}
