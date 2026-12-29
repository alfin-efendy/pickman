# 2. Build the kit from scratch

- Status: accepted
- Date: 2026-12-26
- Decided by: alfin-efendy
- Spec: `docs/specs/2026-12-26-ui-kit-foundation/spec.md`, D2

## Context

pickman takes its components from shadcn/ui and its look and motion from beUI. Unofficial ports of beUI exist for Flutter and Svelte, under the MIT licence. The Flutter one builds on Material in 166 of its 324 files. The Svelte one needs Tailwind and loses beUI's press animation.

## Decision

Everything that reaches a user of the kit is written in this repository. Only Svelte, the Flutter SDK and egui come from outside. The ports may be read, and what is adapted from another project carries its notice in `THIRD_PARTY_NOTICES.md`.

## Options not chosen

- Build on the beUI ports: they bring Material and Tailwind along, and no port exists for egui.
- Build on bits-ui, Tailwind or Material directly: the kit would give up control over its look, its motion and its dependencies.

## Consequences

The kit has to write and test its own springs, focus handling, lists and overlays. The text field in Flutter is the most expensive of them. Applications get almost no dependencies.
