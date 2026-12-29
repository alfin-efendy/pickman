# 1. Write one contract per component and build three platforms together

- Status: accepted
- Date: 2026-12-26
- Decided by: alfin-efendy
- Spec: `docs/specs/2026-12-26-ui-kit-foundation/spec.md`, D11

## Context

pickman has to look and behave alike in Svelte, Flutter and egui. No ready tool keeps three such kits equal, and copies of a kit drift apart without anyone noticing.

## Decision

Values and component contracts are data in `design/`. A generator turns them into CSS, Dart and Rust. The code of a component is written by hand on each platform, and the same test cases run on all three. Components are built on all three platforms at once, wave by wave.

## Options not chosen

- Svelte first, then port: the copies drift, and the limits of egui show only after 66 components exist.
- Logic once in Rust, through WebAssembly on the web and a foreign function interface in Flutter: every application would carry a compiled module. Focus, text input and screen readers would still be written per platform.

## Consequences

The generator has to be written and kept, and behaviour is written three times. When the cases of Button and Switch cannot run unchanged on all three platforms, the work stops and this decision is taken again.
