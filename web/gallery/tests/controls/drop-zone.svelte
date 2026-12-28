<script lang="ts">
  // A small control right beside a place on which something can be dropped.
  import Small from "./small.svelte"

  let { onPress, onOther }: { onPress?: () => void; onOther?: (what: string) => void } = $props()
</script>

<div class="row">
  <Small {onPress} />
  <div
    role="group"
    aria-label="Files"
    class="zone"
    data-part="other"
    ondragover={(event) => event.preventDefault()}
    ondrop={(event) => {
      event.preventDefault()
      onOther?.("dropped")
    }}
  ></div>
</div>
<p>
  <span
    role="listitem"
    draggable="true"
    data-part="label"
    ondragstart={(event) => event.dataTransfer?.setData("text/plain", "a file")}
  >
    A file
  </span>
</p>

<style>
  .row {
    display: flex;
    align-items: center;
  }

  .zone {
    width: 80px;
    height: 32px;
  }
</style>
