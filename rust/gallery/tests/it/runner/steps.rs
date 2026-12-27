//! The eight steps of a case, as a user or the application carries them out.

use eframe::egui::{Event, Key, Modifiers, PointerButton, Pos2};
use serde_json::Value as Json;

use super::Fault;
use super::contract::{entries, only_known, unknown, value_of};
use super::stage::Stage;

impl Stage {
    /// Carries out one step and draws what it changed, but lets no time go on after it.
    pub fn take(&mut self, step: &Json) -> Result<(), Fault> {
        for (kind, what) in entries(step) {
            let word = what.as_str().unwrap_or_default();
            let done = match kind.as_str() {
                "focus" => self.focus(word),
                "press" => self.press_down(word, 0.0).map(|at| self.let_go(at)),
                "hold" => self.hold(what).map(|at| self.let_go(at)),
                "hover" => self.reach(word).map(|place| self.point(place.center())),
                "key" => self.key(word),
                "type" => {
                    for letter in word.chars() {
                        self.letter(letter);
                    }
                    Ok(())
                }
                "set" => {
                    for (name, value) in entries(what) {
                        self.scene_mut().options.set(name, value_of(value));
                    }
                    Ok(())
                }
                "wait" => {
                    self.wait(what.as_f64().unwrap_or_default());
                    Ok(())
                }
                _ => Err(unknown(kind)),
            };
            done.map_err(|fault| format!("step {step}: {fault}"))?;
        }
        self.draw();
        Ok(())
    }

    /// Carries out the last step of an example. A part that it holds down stays so.
    pub fn take_and_stay(&mut self, step: &Json) -> Result<(), Fault> {
        let Some(what) = step.get("hold") else {
            return self.take(step);
        };
        self.hold(what).map_err(|fault| format!("step {step}: {fault}"))?;
        self.draw();
        Ok(())
    }

    /// Goes there with Tab, because egui tells a component how the focus came. What Tab leaves out, such
    /// as a radio that is not chosen, is given the focus behind a key, without a pointer.
    fn focus(&mut self, name: &str) -> Result<(), Fault> {
        self.reach(name)?;
        // Tab itself may take the part away. Then nothing has the focus, and that is not there either.
        let is_there = |stage: &Self| {
            let part = stage.part(name);
            part.is_some_and(|part| stage.focused() == Some(part.id))
        };
        let mut stops = Vec::new();
        loop {
            self.stroke(Key::Tab, Modifiers::NONE, None);
            self.draw();
            if is_there(self) {
                return Ok(());
            }
            match self.focused() {
                Some(stop) if !stops.contains(&stop) => stops.push(stop),
                // It has gone round.
                _ => break,
            }
        }
        if let Some(part) = self.part(name) {
            self.window.ctx.memory_mut(|memory| memory.request_focus(part.id));
        }
        self.draw();
        if is_there(self) {
            Ok(())
        } else {
            Err(format!("{name} does not take the focus"))
        }
    }

    /// Holds a part down for the time that the step gives, and says where.
    fn hold(&mut self, what: &Json) -> Result<Pos2, Fault> {
        only_known(what, &["part", "ms"])?;
        let part = what["part"].as_str().unwrap_or_default();
        self.press_down(part, what["ms"].as_f64().unwrap_or_default())
    }

    /// Presses the middle of what can be seen of a part, for `ms`, and does not let go.
    fn press_down(&mut self, name: &str, ms: f64) -> Result<Pos2, Fault> {
        let at = self.reach(name)?.center();
        self.point(at);
        self.button(at, true);
        if ms > 0.0 {
            self.wait(ms);
        }
        Ok(at)
    }

    fn let_go(&mut self, at: Pos2) {
        self.button(at, false);
    }

    fn button(&mut self, at: Pos2, pressed: bool) {
        let event = Event::PointerButton {
            pos: at,
            button: PointerButton::Primary,
            pressed,
            modifiers: Modifiers::NONE,
        };
        self.frame(0.0, vec![event]);
    }

    fn point(&mut self, at: Pos2) {
        self.frame(0.0, vec![Event::PointerMoved(at)]);
    }

    /// Strikes a key by its name on the web, such as `Shift+Tab`.
    fn key(&mut self, name: &str) -> Result<(), Fault> {
        // The key `+` itself has nothing behind it.
        let (held, key) = match name.rsplit_once('+') {
            Some((held, key)) if !key.is_empty() => (held, key),
            _ => ("", name),
        };
        let mut modifiers = Modifiers::NONE;
        for modifier in held.split('+').filter(|modifier| !modifier.is_empty()) {
            modifiers |= match modifier {
                "Shift" => Modifiers::SHIFT,
                "Control" => Modifiers::CTRL | Modifiers::COMMAND,
                "Alt" => Modifiers::ALT,
                _ => return Err(format!("there is no key {modifier} to hold")),
            };
        }
        let mut letters = if key == "Space" { " " } else { key }.chars();
        let letter = letters.next().filter(|_| letters.next().is_none());
        let key = Key::from_name(key).ok_or_else(|| format!("no keyboard has a key {key}"))?;
        self.stroke(key, modifiers, letter);
        Ok(())
    }

    /// Writes one letter, also one that egui has no key for. A line break is the key Enter, because a text
    /// field of egui takes none as a text.
    fn letter(&mut self, letter: char) {
        match Key::from_name(&letter.to_string()) {
            _ if letter == '\n' => self.stroke(Key::Enter, Modifiers::NONE, None),
            Some(key) => self.stroke(key, Modifiers::NONE, Some(letter)),
            None => self.frame(0.0, vec![Event::Text(letter.to_string())]),
        }
        self.draw();
    }

    /// A key goes down and up again. As in a window, the letter that it writes comes with it, unless
    /// something is held that makes a shortcut of it.
    fn stroke(&mut self, key: Key, modifiers: Modifiers, letter: Option<char>) {
        let event = |pressed| Event::Key {
            key,
            physical_key: None,
            pressed,
            repeat: false,
            modifiers,
        };
        let mut down = vec![Event::ModifiersChanged(modifiers), event(true)];
        if let Some(letter) = letter
            && !modifiers.ctrl
            && !modifiers.alt
        {
            down.push(Event::Text(letter.to_string()));
        }
        self.frame(0.0, down);
        self.frame(0.0, vec![event(false), Event::ModifiersChanged(Modifiers::NONE)]);
    }
}
