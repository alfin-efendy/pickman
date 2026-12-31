//! What several components draw alike, such as the focus line, and what their looks are made of.

mod announce;
mod button_room;
mod choice_row;
mod content;
mod cut_text;
mod digits;
mod drawn_late;
mod entries;
mod exchange;
mod field_error;
mod field_scope;
mod focus;
mod follow;
mod group;
mod handed_press;
mod input_group_scope;
mod kept;
pub mod look;
mod names;
mod panel;
mod part;
mod pill;
mod press;
mod remembered;
mod row_height;
mod row_sight;
mod scroll_row;
mod spinner_ring;
mod surface;
mod text_field;
mod text_frame;
mod text_row;
mod texts;
mod trigger_scope;

pub use announce::{Announcement, announce};
pub(crate) use button_room::{ButtonRoom, ButtonWidth, widest_that_fits};
pub use choice_row::{ChoiceLook, ChoiceRow};
pub(crate) use content::expect_size;
pub use content::{DrawnContent, draw_content, known_size};
pub use cut_text::{CutText, cut_job, cut_text};
pub use digits::digits;
pub(crate) use drawn_late::DrawnLate;
pub use entries::{Entry, EntryInk, EntryLook, EntryRow, entry_ids, first_with_each_value, report_values};
pub use exchange::{ExchangeFades, ExchangeKey, exchange};
pub(crate) use field_error::{ErrorMotion, ErrorNow, ErrorOf, follow_error};
pub(crate) use field_scope::ControlInField;
pub use field_scope::FieldScope;
pub use focus::{focus_by_pointer, focused_by_key};
pub use follow::following;
pub use group::{GroupFocus, group_focus};
pub(crate) use handed_press::{MeantFor, hand_on, hands_on, stood_for, takes_press, without_pointer};
pub use input_group_scope::{InputGroupScope, InputInGroup};
pub(crate) use kept::{keep, kept};
pub use names::{name_control, needs_a_name, press_control};
pub use panel::{
    PanelAnswer, PanelChange, PanelClose, PanelFocus, PanelKind, PanelLook, PanelMotion, PanelMovements,
    PanelOptions, PanelStack, StackedPanel, panel, panel_stack,
};
pub(crate) use part::mark;
pub use part::{Drawn, Part, drawn, part, record_parts, use_as};
pub use pill::{PillTarget, pill};
pub use press::{Press, PressOptions, PressScale, TakesFocus, moved, pressable, take_room};
pub(crate) use press::{bring_into_view, keep_focus, name_of, pressable_as};
pub use remembered::remembered;
pub use row_height::row_height;
pub(crate) use row_sight::{
    RowInFrame, RowSight, asked_to_show, buttons_since, show_only_the_frame, widgets_until_now,
};
pub use scroll_row::{ActiveEntries, RowEntry, ring_in_row, scroll_row};
pub use spinner_ring::spinner_ring;
pub(crate) use surface::faint;
pub use surface::{Surface, fading};
pub(crate) use text_field::{Lines, Step, TextField, TextFieldLook};
pub(crate) use text_frame::text_frame_of;
pub use text_frame::{TextFrameLook, TextFrameState, text_frame};
pub use text_row::{TextRow, TextStyles};
pub use texts::{plain_text, text_job, wrapped};
pub use trigger_scope::{Trigger, TriggerScope};
