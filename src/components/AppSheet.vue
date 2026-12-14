<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLume } from '../plugin'
import { lockScroll, unlockScroll } from '../scroll-lock'
import AppGrabber from './AppGrabber.vue'
import { useSheetViewport } from '../sheet-viewport'

const props = withDefaults(
  defineProps<{
    show: boolean
    title?: string
    /** auto: 手机底部弹 / 桌面居中弹；bottom: 始终底部；center: 始终居中 */
    position?: 'auto' | 'bottom' | 'center'
    closeOnOverlay?: boolean
    glass?: boolean
    maxWidth?: string
    /** 底部抽屉顶部的小横杠 */
    handle?: boolean
    /** 拖动小横杠 / 顶部往下拖关闭 */
    dragClose?: boolean
    /** 拖动关闭阈值（px） */
    closeThreshold?: number
    /** 面板最大高度（默认铺到可见区域顶部留 12px；底部抽屉内容超出时内部滚动） */
    maxHeight?: string | number
    /** 输入法弹出时跟随可见区域上移并避免遮挡输入框 */
    keyboardAvoid?: boolean
    /** 触感震动（小横杠起拖） */
    haptic?: boolean
    /** 弹层层级 */
    zIndex?: number
  }>(),
  {
    position: 'auto',
    closeOnOverlay: true,
    glass: undefined,
    maxWidth: '520px',
    handle: true,
    dragClose: true,
    closeThreshold: 64,
    maxHeight: '',
    keyboardAvoid: true,
    haptic: true,
    zIndex: 1000
  }
)

const emit = defineEmits<{ (e: 'update:show', v: boolean): void }>()
const ui = useLume()

// 桌面断点与 CSS 保持一致（768px）：auto 在桌面上变居中弹窗
const isDesktop = ref(false)
let mq: MediaQueryList | null = null
function syncViewport() {
  isDesktop.value = !!mq?.matches
}

const isBottom = computed(
  () => props.position === 'bottom' || (props.position === 'auto' && !isDesktop.value)
)
const showGrabber = computed(() => props.handle && isBottom.value)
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
  // 只能往下拖；往上不跟随（保持 0）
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
  const s: Record<string, string> = {
    maxWidth: props.maxWidth,
    maxHeight: props.maxHeight !== '' ? `min(${cssLength(props.maxHeight)}, ${cap})` : cap
  }
  if (dragY.value > 0) {
    s.transform = `translateY(${dragY.value}px)`
    s['--lume-sheet-blur-scale'] = String(dragRemain.value)
  }
  return s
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
    if (closingByDrag.value) return // 等离场动画结束（@after-leave）再清理
    clearCloseTimer()
    dragging.value = false
    dragY.value = 0
    unlock()
  },
  { immediate: true }
)

function close() {
  emit('update:show', false)
}
</script>

<template>
  <Teleport to="body">
    <Transition name="lume-sheet" @after-leave="onAfterLeave">
      <div
        v-if="show"
        class="lume-overlay"
        :style="overlayStyle"
        @click.self="closeOnOverlay && close()"
      >
        <div
          ref="panelRef"
          class="lume-panel"
          :class="[
            `lume-panel--${position}`,
            {
              'lume-panel--glass': glassOn,
              'lume-panel--with-handle': showGrabber,
              'lume-panel--dragging': dragging
            }
          ]"
          :style="panelStyle"
          role="dialog"
          aria-modal="true"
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
            <slot />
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
  transition: opacity var(--lume-dur) var(--lume-ease),
    -webkit-backdrop-filter var(--lume-dur) var(--lume-ease),
    backdrop-filter var(--lume-dur) var(--lume-ease);
}
.lume-panel {
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--lume-surface);
  color: var(--lume-text);
  border: 1px solid var(--lume-border);
  border-radius: var(--lume-radius-lg) var(--lume-radius-lg) 0 0;
  padding: var(--lume-pad);
  padding-bottom: calc(var(--lume-pad) + env(safe-area-inset-bottom));
  box-shadow: 0 -8px 30px rgba(0, 0, 0, 0.3);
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

/* 桌面：auto / center 变居中弹窗 */
@media (min-width: 768px) {
  .lume-overlay { align-items: center; }
  .lume-panel--auto,
  .lume-panel--center {
    border-radius: var(--lume-radius-lg);
  }
}

.lume-sheet-enter-active,
.lume-sheet-leave-active { transition: opacity var(--lume-dur) var(--lume-ease); }
.lume-sheet-enter-active .lume-panel,
.lume-sheet-leave-active .lume-panel { transition: transform var(--lume-dur-slow) var(--lume-ease); }
.lume-sheet-enter-from,
.lume-sheet-leave-to { opacity: 0; }
.lume-sheet-enter-from .lume-panel:not(.lume-panel--dragging),
.lume-sheet-leave-to .lume-panel:not(.lume-panel--dragging) { transform: translateY(18px) scale(0.98); }
</style>
