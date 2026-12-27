//! The component of `tools/contracts/test/every-form.json`, which the tests of the writer call
//! `ToggleGroup`: it takes every option of that contract, and draws nothing but its contents. The
//! copy that the tests build adds the modules `look` and `tests` at its end.

use crate::shared::look::{Content, IconOption};

use look::{
    ToggleGroupAnswer, ToggleGroupEntry, ToggleGroupEvent, ToggleGroupUndo, ToggleGroupValue,
    ToggleGroupVariant,
};

#[allow(dead_code, reason = "it takes the options and draws hardly any of them")]
pub struct ToggleGroup<'a> {
    items: Vec<ToggleGroupEntry<'a>>,
    value: ToggleGroupValue<'a>,
    label: Option<String>,
    trigger: Option<Content<'a>>,
    pressed: Option<&'a mut bool>,
    variant: ToggleGroupVariant,
    icon: Option<IconOption<'a>>,
    rows: f32,
    undo: Option<ToggleGroupUndo>,
    control: Option<egui::Id>,
    loading: bool,
    disabled: bool,
}

impl<'a> ToggleGroup<'a> {
    pub fn new(items: Vec<ToggleGroupEntry<'a>>, value: &'a mut Option<String>) -> Self {
        Self::of(items, ToggleGroupValue::One(value))
    }

    pub fn multiple(items: Vec<ToggleGroupEntry<'a>>, value: &'a mut Vec<String>) -> Self {
        Self::of(items, ToggleGroupValue::Several(value))
    }

    fn of(items: Vec<ToggleGroupEntry<'a>>, value: ToggleGroupValue<'a>) -> Self {
        Self {
            items,
            value,
            label: None,
            trigger: None,
            pressed: None,
            variant: ToggleGroupVariant::default(),
            icon: None,
            rows: 3.0,
            undo: None,
            control: None,
            loading: false,
            disabled: false,
        }
    }

    pub fn label(mut self, label: impl Into<String>) -> Self {
        self.label = Some(label.into());
        self
    }

    pub fn trigger(mut self, trigger: impl FnOnce(&mut egui::Ui) + 'a) -> Self {
        self.trigger = Some(Box::new(trigger));
        self
    }

    pub fn pressed(mut self, pressed: &'a mut bool) -> Self {
        self.pressed = Some(pressed);
        self
    }

    pub fn variant(mut self, variant: ToggleGroupVariant) -> Self {
        self.variant = variant;
        self
    }

    pub fn icon(mut self, icon: impl Into<IconOption<'a>>) -> Self {
        self.icon = Some(icon.into());
        self
    }

    pub fn rows(mut self, rows: f32) -> Self {
        self.rows = rows;
        self
    }

    pub fn undo(mut self, undo: ToggleGroupUndo) -> Self {
        self.undo = Some(undo);
        self
    }

    pub fn control(mut self, control: egui::Id) -> Self {
        self.control = Some(control);
        self
    }

    pub fn loading(mut self, loading: bool) -> Self {
        self.loading = loading;
        self
    }

    pub fn disabled(mut self, disabled: bool) -> Self {
        self.disabled = disabled;
        self
    }

    /// Every event of the contract at once, in this order, with what the options say.
    pub fn show(self, ui: &mut egui::Ui) -> ToggleGroupAnswer {
        if let Some(trigger) = self.trigger {
            trigger(ui);
        }
        let mut answer = ToggleGroupAnswer::new(ui.label(self.label.unwrap_or_default()));
        for entry in &self.items {
            let part = |word: &str| format!("row/{word}");
            match entry {
                ToggleGroupEntry::Action(action) => answer.events.push(ToggleGroupEvent::EntryPress {
                    part: part(&action.label),
                }),
                ToggleGroupEntry::Radio(radio) => {
                    answer.events.push(ToggleGroupEvent::EntryValueChange {
                        part: part(&radio.options.len().to_string()),
                        value: radio.value.clone().unwrap_or_default(),
                    });
                }
                ToggleGroupEntry::Submenu(_) | ToggleGroupEntry::Separator => {}
            }
        }
        if self.undo.is_some() {
            answer.events.push(ToggleGroupEvent::UndoPress);
        }
        if let Some(pressed) = self.pressed {
            *pressed = !*pressed;
            answer.events.push(ToggleGroupEvent::PressedChange(*pressed));
        }
        match self.value {
            ToggleGroupValue::One(value) => {
                *value = Some("wide".to_owned());
                answer.events.push(ToggleGroupEvent::ValueChange(value.clone()));
            }
            ToggleGroupValue::Several(value) => {
                value.push("wide".to_owned());
                answer.events.push(ToggleGroupEvent::ValuesChange(value.clone()));
            }
        }
        answer.events.push(ToggleGroupEvent::Submit);
        answer
    }
}
