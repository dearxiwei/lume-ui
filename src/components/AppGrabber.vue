<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { createDrag1D } from '../drag'
import { haptic } from '../haptics'

const props = withDefaults(
  defineProps<{ disabled?: boolean; haptic?: boolean; label?: string }>(),
  {
    disabled: false,
    haptic: true,
    label: '拖动关闭'
  }
)

const emit = defineEmits<{
  (e: 'start'): void
  (e: 'move', dy: number): void
  (e: 'end', dy: number, canceled: boolean): void
}>()

const drag = createDrag1D({
  axis: 'y',
  activationDistance: 3,
  directionRatio: 1,
  onStart() {
    if (props.haptic) haptic('select')
    emit('start')
  },
  onMove(dy) {
    emit('move', dy)
  },
  onEnd(dy, _ev, canceled) {
    emit('end', dy, canceled)
  }
})

function onPointerDown(ev: PointerEvent) {
  if (props.disabled) return
  drag.start(ev)
}

onBeforeUnmount(() => drag.destroy())
</script>

<template>
  <div
    class="lume-grabber"
    :class="{ 'lume-grabber--disabled': disabled }"
    role="button"
    :aria-label="label"
    tabindex="-1"
    @pointerdown="onPointerDown"
  >
    <span class="lume-grabber__bar" />
  </div>
</template>

<style scoped>
.lume-grabber {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 22px;
  margin: -4px 0 6px;
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.lume-grabber:active {
  cursor: grabbing;
}
.lume-grabber--disabled {
  cursor: default;
  touch-action: auto;
}
.lume-grabber__bar {
  width: 38px;
  height: 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--lume-text) 26%, transparent);
  transition: width var(--lume-dur) var(--lume-ease),
    background var(--lume-dur) var(--lume-ease);
}
.lume-grabber:active .lume-grabber__bar {
  width: 46px;
  background: color-mix(in srgb, var(--lume-text) 42%, transparent);
}
</style>
