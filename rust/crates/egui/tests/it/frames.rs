//! Frames of egui without a window, each at a time that the test gives.

use core::time::Duration;

use egui::{Context, RawInput, Shape, Ui, ViewportId};

/// What one frame gave.
pub struct Frame<R> {
    /// What the last pass of the frame returned.
    pub value: R,
    pub shapes: Vec<Shape>,
    /// Whether egui wants to draw the next frame at once.
    pub asks: bool,
}

/// One frame that begins at `ms`.
pub fn frame<R>(ctx: &Context, ms: f64, draw: impl FnMut(&mut Ui) -> R) -> Frame<R> {
    let input = RawInput {
        time: Some(ms / 1000.0),
        ..RawInput::default()
    };
    frame_with(ctx, input, draw)
}

/// One frame with an input of its own.
pub fn frame_with<R>(ctx: &Context, input: RawInput, mut draw: impl FnMut(&mut Ui) -> R) -> Frame<R> {
    let mut value = None;
    let mut output = ctx.run_ui(input, |ui| value = Some(draw(ui)));
    let shapes = core::mem::take(&mut output.shapes);
    let asks = output.viewport_output[&ViewportId::ROOT].repaint_delay == Duration::ZERO;
    output.drop_without_applying_deltas();
    Frame {
        value: value.unwrap_or_else(|| panic!("a frame without a pass")),
        shapes: shapes.into_iter().map(|clipped| clipped.shape).collect(),
        asks,
    }
}

/// A context whose first frames are over, so that only the test makes it ask for another one.
/// The last of them began at 0 ms.
pub fn rested() -> Context {
    let ctx = Context::default();
    for ms in [-3.0, -2.0, -1.0, 0.0] {
        frame(&ctx, ms, |_| ());
    }
    ctx
}
