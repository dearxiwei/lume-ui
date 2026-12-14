<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLume } from '../plugin'
import { lockScroll, unlockScroll } from '../scroll-lock'
import { haptic as triggerHaptic } from '../haptics'
import AppGrabber from './AppGrabber.vue'
import { useSheetViewport } from '../sheet-viewport'

interface Action {
  name?: string
  label: string
  danger?: boolean
  disabled?: boolean
}

const props = withDefaults(
  defineProps<{
    show: boolean
    title?: string
    actions?: Action[]
    cancelText?: string
    closeOnOverlay?: boolean
    glass?: boolean
    /** 底部抽屉顶部的小横杠 */
    handle?: boolean
    /** 拖动小横杠 / 顶部往下拖关闭 */
    dragClose?: boolean
    /** 拖动关闭阈值（px） */
    closeThreshold?: number
    /** 面板最大高度（默认铺到可见区域顶部留 12px；内容超出时内部滚动） */
    maxHeight?: string | number
    /** 输入法弹出时跟随可见区域上移 */
    keyboardAvoid?: boolean
    /** 触感震动（选择与拖动） */
    haptic?: boolean
    /** 弹层层级 */
    zIndex?: number
  }>(),
  {
    actions: () => [],
    cancelText: '取消',
    closeOnOverlay: true,
    glass: undefined,
    handle: true,
    dragClose: true,
    closeThreshold: 64,
    maxHeight: '',
    keyboardAvoid: true,
    haptic: true,
    zIndex: 1000
  }
)

const emit = defineEmits<{
  (e: 'update:show', v: boolean): void
  (e: 'select', action: Action, index: number): void
}>()

const ui = useLume()

const isDesktop = ref(false)
let mq: MediaQueryList | null = null
function syncViewport() {
  isDesktop.value = !!mq?.matches
}
const showGrabber = computed(() => props.handle && !isDesktop.value)
const glassOn = computed(() => props.glass ?? ui.config.glass)

const panelRef = ref<HTMLElement | null>(null)
const bodyRef = ref<HTMLElement | null>(null)
const { viewportStyle, onFocusIn } = useSheetViewport(bodyRef, () => props.keyboardAvoid)
const dragY = ref(0)
const dragging = ref(false)
const closingByDrag = ref(false)
let closeTimer = 0
let panelHeight = 0
let scrollLocked = false

function lock() {
  if (scrollLocked) return
  lockScroll()
  scrollLocked = true
}
function unlock() {
  if (!scrollLocked) return
  unlockScroll()
  scrollLocked = false
}
function clearCloseTimer() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = 0
  }
}
function onGrabStart() {
  if (!props.dragClose) return
  clearCloseTimer()
  closingByDrag.value = false
  dragging.value = true
  dragY.value = 0
  panelHeight = panelRef.value?.offsetHeight || 320
}
function onGrabMove(dy: number) {
  if (!dragging.value) return
  dragY.value = Math.max(0, dy)
}
function onGrabEnd(dy: number, canceled: boolean) {
  if (!dragging.value) return
  dragging.value = false
  const threshold = Math.max(0, props.closeThreshold)
  if (!canceled && dy >= threshold) {
    closingByDrag.value = true
    const h = panelHeight || panelRef.value?.offsetHeight || 320
    // 直接滑到完全离屏：模糊/遮罩同一段动画里归零，避免拖下去后模糊残留
    dragY.value = h + 8
    clearCloseTimer()
    closeTimer = window.setTimeout(() => {
      closeTimer = 0
      emit('update:show', false)
    }, 220)
  } else {
    dragY.value = 0
  }
}
function onAfterLeave() {
  clearCloseTimer()
  dragY.value = 0
  dragging.value = false
  closingByDrag.value = false
  panelHeight = 0
  unlock()
}
const dragRemain = computed(() => {
  if (dragY.value <= 0) return 1
  const h = panelHeight || 320
  return Math.max(0, 1 - dragY.value / h)
})

function cssLength(v: number | string) {
  return typeof v === 'number' ? `${v}px` : v
}

const panelStyle = computed<Record<string, string>>(() => {
  const cap = 'calc(100% - 12px - env(safe-area-inset-top))'
  const out: Record<string, string> = {
    maxHeight: props.maxHeight !== '' ? `min(${cssLength(props.maxHeight)}, ${cap})` : cap
  }
  if (dragY.value > 0) {
    out.transform = `translateY(${dragY.value}px)`
    out['--lume-sheet-blur-scale'] = String(dragRemain.value)
  }
  return out
})
const overlayStyle = computed<Record<string, string>>(() => {
  const out: Record<string, string> = { ...viewportStyle.value, zIndex: String(props.zIndex) }
  const remain = dragY.value > 0 ? dragRemain.value : 1
  if (dragY.value > 0) {
    out.opacity = String(remain)
    out['--lume-sheet-blur-scale'] = String(remain)
  }
  if (glassOn.value) {
    const blur = (ui.config.blur ?? 20) * 0.35 * remain
    const value = `blur(${blur.toFixed(2)}px) saturate(160%)`
    out.webkitBackdropFilter = value
    out.backdropFilter = value
  }
  return out
})

watch(
  () => props.show,
  (v) => {
    if (v) {
      clearCloseTimer()
      closingByDrag.value = false
      dragging.value = false
      dragY.value = 0
      lock()
      return
    }
    if (closingByDrag.value) return
    clearCloseTimer()
    dragging.value = false
    dragY.value = 0
    unlock()
  },
  { immediate: true }
)
onMounted(() => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    mq = window.matchMedia('(min-width: 768px)')
    syncViewport()
    mq.addEventListener?.('change', syncViewport)
  }
})
onBeforeUnmount(() => {
  mq?.removeEventListener?.('change', syncViewport)
  clearCloseTimer()
  unlock()
})

function close() {
  emit('update:show', false)
}
function pick(a: Action, i: number) {
  if (a.disabled) return
  if (props.haptic) triggerHaptic(a.danger ? 'warning' : 'tap')
  emit('select', a, i)
  close()
}
</script>

<template>
  <Teleport to="body">
    <Transition name="lume-as" @after-leave="onAfterLeave">
      <div
        v-if="show"
        class="lume-overlay"
        :style="overlayStyle"
        @click.self="closeOnOverlay && close()"
      >
        <div
          ref="panelRef"
          class="lume-panel"
          :class="{
            'lume-panel--glass': glassOn,
            'lume-panel--with-handle': showGrabber,
            'lume-panel--dragging': dragging
          }"
          :style="panelStyle"
          role="dialog"
          @focusin="onFocusIn"
        >
          <AppGrabber
            v-if="showGrabber"
            :disabled="!dragClose"
            :haptic="haptic"
            @start="onGrabStart"
            @move="onGrabMove"
            @end="onGrabEnd"
          />
          <div v-if="title" class="lume-panel__title">{{ title }}</div>
          <div ref="bodyRef" class="lume-panel__body">
            <button
              v-for="(a, i) in actions"
              :key="i"
              type="button"
              class="lume-action"
              :class="{ 'lume-action--danger': a.danger }"
              :disabled="a.disabled"
              @click="pick(a, i)"
            >
              {{ a.label }}
            </button>
            <div class="lume-action__gap" />
            <button type="button" class="lume-action lume-action--cancel" @click="close">
              {{ cancelText }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.lume-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: var(--lume-mask);
  overscroll-behavior: contain;
  transition: opacity var(--lume-dur) var(--lume-ease),
    -webkit-backdrop-filter var(--lume-dur) var(--lume-ease),
    backdrop-filter var(--lume-dur) var(--lume-ease);
}
.lume-panel {
  width: 100%;
  max-width: var(--lume-panel-max);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--lume-surface);
  color: var(--lume-text);
  border: 1px solid var(--lume-border);
  border-radius: var(--lume-radius-lg) var(--lume-radius-lg) 0 0;
  padding: var(--lume-pad);
  padding-bottom: calc(var(--lume-pad) + env(safe-area-inset-bottom));
  transition: transform var(--lume-dur) var(--lume-ease),
    -webkit-backdrop-filter var(--lume-dur) var(--lume-ease),
    backdrop-filter var(--lume-dur) var(--lume-ease);
}
.lume-panel--with-handle {
  padding-top: 8px;
}
.lume-panel--dragging {
  transition: none;
}
.lume-panel--glass {
  background: color-mix(in srgb, var(--lume-surface) var(--lume-glass-ratio), transparent);
  -webkit-backdrop-filter: blur(calc(var(--lume-glass-blur-strong) * var(--lume-sheet-blur-scale, 1)))
    saturate(180%);
  backdrop-filter: blur(calc(var(--lume-glass-blur-strong) * var(--lume-sheet-blur-scale, 1)))
    saturate(180%);
}
@supports not ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px))) {
  .lume-panel--glass {
    background: var(--lume-surface);
  }
}
.lume-panel__title { flex: none; text-align: center; font-weight: 600; margin-bottom: 10px; }
.lume-panel__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}
.lume-action {
  display: block;
  width: 100%;
  padding: 13px;
  border: 0;
  background: var(--lume-surface-2);
  color: var(--lume-text);
  font: inherit;
  font-size: var(--lume-font);
  border-radius: var(--lume-radius-sm);
  cursor: pointer;
  transition: background var(--lume-dur) var(--lume-ease);
}
.lume-action + .lume-action { margin-top: 8px; }
.lume-action:active { background: var(--lume-border); }
.lume-action--danger { color: var(--lume-danger); }
.lume-action--cancel { background: transparent; color: var(--lume-muted); }
.lume-action__gap { height: 8px; }
.lume-action:disabled { opacity: 0.5; }
@media (min-width: 768px) {
  .lume-overlay { align-items: center; }
  .lume-panel { border-radius: var(--lume-radius-lg); }
}
.lume-as-enter-active,
.lume-as-leave-active { transition: opacity var(--lume-dur) var(--lume-ease); }
.lume-as-enter-active .lume-panel,
.lume-as-leave-active .lume-panel { transition: transform var(--lume-dur-slow) var(--lume-ease); }
.lume-as-enter-from,
.lume-as-leave-to { opacity: 0; }
.lume-as-enter-from .lume-panel:not(.lume-panel--dragging),
.lume-as-leave-to .lume-panel:not(.lume-panel--dragging) { transform: translateY(18px); }
</style>
