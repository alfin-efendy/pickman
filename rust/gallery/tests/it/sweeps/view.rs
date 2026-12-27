//! What a frame of an example shows: its texts, and in which panel each text, node and part stands. egui
//! hands over what it paints in one list, so a plugin notes the layers at the end of each frame.

use core::iter;
use std::collections::BTreeMap;

use eframe::egui::accesskit::NodeId;
use eframe::egui::{Context, LayerId, Plugin, Ui, WidgetRect};
use pickman_egui::shared::Part;

use crate::runner::access::Access;
use crate::runner::stage::{Stage, Window};
use crate::window::{Text, texts, texts_in};

/// The layers of the last frame.
#[derive(Clone, Default)]
struct Layers {
    /// Each with the panel that it belongs to, or the page. A layer that a part is moved in has no place of
    /// its own, and belongs to the one that it was made for. None when egui does not know which.
    panels: Vec<(LayerId, Option<LayerId>)>,
    /// Every text with its layer.
    texts: Vec<(LayerId, Text)>,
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
        self.texts.clear();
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
                    let texts = texts_in([&shape]).into_iter();
                    self.texts.extend(texts.map(|text| (*layer, text)));
                }
            });
        }
    }
}

/// From now on, the layers of the texts are noted.
pub fn note_layers(ctx: &Context) {
    ctx.add_plugin(Layers::default());
}

/// The last frame of a stage whose layers are noted.
pub struct View<'a> {
    pub window: &'a Window,
    /// Every text that is not transparent, also one that something cuts.
    pub texts: Vec<Text>,
    layers: Layers,
    /// Whatever has a place in egui, by its node.
    widgets: BTreeMap<NodeId, WidgetRect>,
}

impl<'a> View<'a> {
    pub fn new(stage: &'a Stage) -> Self {
        let window = &stage.window;
        let mut texts = texts(window);
        texts.retain(|text| text.opacity > 0.0 && !text.text.trim().is_empty());
        let layers = window.ctx.plugin_opt::<Layers>();
        let widgets = window.ctx.viewport(|viewport| {
            let layers = viewport.prev_pass.widgets.layers();
            let widgets = layers.flat_map(|(_, widgets)| widgets);
            widgets
                .map(|widget| (widget.id.accesskit_id(), *widget))
                .collect()
        });
        Self {
            window,
            texts,
            layers: layers.map_or_else(Layers::default, |layers| layers.lock().clone()),
            widgets,
        }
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
        let mut texts = self.layers.texts.iter();
        let found = texts.find(|(_, known)| {
            known.text == text.text && known.place == text.place && known.clip == text.clip
        });
        found.map(|(layer, _)| *layer)
    }
}
