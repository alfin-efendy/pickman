<script lang="ts">
  // The place of the control in a Field. `bind:control` tells the Field what stands there, also on a server, which
  // then draws the Field once more: its label stands before the control.
  import type { Snippet } from "svelte"

  import { setFieldScope, type ControlOfField, type FieldScope } from "../shared/field-scope"

  type Props = Omit<FieldScope, "join"> & {
    control?: ControlOfField | undefined
    children?: Snippet | undefined
  }

  let {
    key,
    id,
    label,
    description,
    error,
    required,
    disabled,
    control = $bindable(),
    children,
  }: Props = $props()

  /** Those that are there now: when one takes the place of another, that one may go later than it comes. */
  let all: ControlOfField[] = []

  setFieldScope({
    get key() {
      return key
    },
    get id() {
      return id
    },
    get label() {
      return label
    },
    get description() {
      return description
    },
    get error() {
      return error
    },
    get required() {
      return required
    },
    get disabled() {
      return disabled
    },
    join(it) {
      all = [...all, it]
      control = all[0]
      return () => {
        all = all.filter((one) => one !== it)
        control = all[0]
      }
    },
  })
</script>

{@render children?.()}
