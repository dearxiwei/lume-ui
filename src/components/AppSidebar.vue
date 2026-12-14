<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLume } from '../plugin'
import { lockScroll, unlockScroll } from '../scroll-lock'
import { haptic } from '../haptics'
import { createDrag1D } from '../drag'
import { sidebarExternalGesture } from '../sidebar-gesture'

const props = withDefaults(
  defineProps<{
    show: boolean
    /** 贴在屏幕左侧还是右侧 */
    position?: 'left' | 'right'
    /** 拉开后占屏幕宽度的比例（0~1，默认 0.66）；width 显式设置时优先 */
    ratio?: number
    /** 拉开后宽度的额外上限（任意 CSS 长度，如 '360px'；默认不限制） */
    maxWidth?: string
    /** 显式宽度（任意 CSS 长度，优先于 ratio / maxWidth） */
    width?: string
    /** 毛玻璃；默认跟随全局 */
    glass?: boolean
    /** 是否显示遮罩 */
    overlay?: boolean
    closeOnOverlay?: boolean
    /** 允许全局外部拖动打开 */
    dragOpen?: boolean
    /** 允许在面板/遮罩及外部拖动关闭 */
    dragClose?: boolean
    /**
     * 拖动阈值：
     *   0 < threshold <= 1 表示侧栏宽度的比例（默认 0.1 即 10%）
     *   > 1 视为 px
     */
    threshold?: number
    /** 全局快捷键，默认 '/'；传 false 关闭 */
    shortcut?: string | false
    /** 输入框聚焦时不触发快捷键 */
    shortcutIgnoreInput?: boolean
    /** 拖动/开合触感震动 */
    haptic?: boolean
    /** 打开时锁定背景滚动 */
    lockScroll?: boolean
    /** 是否自带内边距 */
    padded?: boolean
    /** 无障碍标题（可选） */
    title?: string
    /** 弹层层级（默认 1000，面板自动 +1） */
    zIndex?: number
  }>(),
  {
    position: 'left',
    ratio: 0.66,
    maxWidth: '',
    width: '',
    glass: undefined,
    overlay: true,
    closeOnOverlay: true,
    dragOpen: true,
    dragClose: true,
    threshold: 0.1,
    shortcutIgnoreInput: true,
    haptic: true,
    lockScroll: true,
    padded: true,
    zIndex: 1000
  }
)

const emit = defineEmits<{
  (e: 'update:show', v: boolean): void
  (e: 'open'): void
  (e: 'close'): void
}>()

const ui = useLume()

const SNAP_MS = 220
const rendered = ref(false)
const progress = ref(0)
const dragging = ref(false)
const panelRef = ref<HTMLElement | null>(null)
let closeTimer = 0
let gen = 0
let scrollLocked = false
let suppressClickUntil = 0
const gestureOwner = {}
let clickGuard: ((ev: MouseEvent) => void) | null = null
let clickPointerClear: (() => void) | null = null
let clickGuardTimer = 0

function removeClickGuard() {
  if (clickGuardTimer) {
    clearTimeout(clickGuardTimer)
    clickGuardTimer = 0
  }
  if (clickGuard) {
    window.removeEventListener('click', clickGuard, true)
    clickGuard = null
  }
  if (clickPointerClear) {
    window.removeEventListener('pointerdown', clickPointerClear, true)
    clickPointerClear = null
  }
}
// 拖动结束后浏览器可能补发一次 click（鼠标按住按钮拖动时），吞掉它
function armClickGuard() {
  removeClickGuard()
  clickGuard = (ev: MouseEvent) => {
    ev.preventDefault()
    ev.stopImmediatePropagation()
    removeClickGuard()
  }
  window.addEventListener('click', clickGuard, true)
  // 下一次新的按下立刻解除，保证拖动之后连续快速点按不被吞
  clickPointerClear = () => removeClickGuard()
  window.addEventListener('pointerdown', clickPointerClear, true)
  clickGuardTimer = window.setTimeout(removeClickGuard, 120)
}

const glassOn = computed(() => props.glass ?? ui.config.glass)
// 左侧栏：向右拖(正) = 打开；右侧栏：向左拖(负) = 打开
const dirSign = computed(() => (props.position === 'left' ? 1 : -1))

const effectiveWidth = computed(() => {
  if (props.width) return props.width
  const r = Math.max(0.05, Math.min(1, props.ratio))
  const pct = `${r * 100}vw`
  return props.maxWidth ? `min(${pct}, ${props.maxWidth})` : pct
})

const panelStyle = computed<Record<string, string>>(() => {
  const p = progress.value
  const tx = props.position === 'left' ? (p - 1) * 100 : (1 - p) * 100
  const out: Record<string, string> = {
    width: effectiveWidth.value,
    transform: `translateX(${tx}%)`,
    zIndex: String(props.zIndex + 1),
    '--lume-sidebar-progress': String(p)
  }
  if (glassOn.value) {
    // 直接写内联模糊值：随打开比例实时变化，拖动时跟手，动画时随 transform 同步过渡
    const base = ui.config.blurStrong ?? 28
    const blur = Math.max(0, base * clamp01(p))
    const value = `blur(${blur.toFixed(2)}px) saturate(180%)`
    out.webkitBackdropFilter = value
    out.backdropFilter = value
  }
  return out
})

const overlayStyle = computed<Record<string, string>>(() => {
  const p = progress.value
  const out: Record<string, string> = { opacity: String(p), zIndex: String(props.zIndex) }
  if (glassOn.value) {
    const blur = (ui.config.blur ?? 20) * 0.35 * p
    const value = `blur(${blur.toFixed(2)}px) saturate(160%)`
    out.webkitBackdropFilter = value
    out.backdropFilter = value
  }
  return out
})

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}
function clearTimer() {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = 0
  }
}
function lock() {
  if (!props.lockScroll || scrollLocked) return
  lockScroll()
  scrollLocked = true
}
function unlock() {
  if (!scrollLocked) return
  unlockScroll()
  scrollLocked = false
}
function widthPx() {
  const el = panelRef.value
  if (el) {
    const w = el.getBoundingClientRect().width
    if (w > 0) return w
  }
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390
  const r = Math.max(0.05, Math.min(1, props.ratio))
  return Math.max(1, vw * r)
}
function thresholdPx() {
  const t = Math.max(0, props.threshold)
  return t <= 1 ? t * widthPx() : t
}

function openAnimated() {
  const my = ++gen
  clearTimer()
  const fresh = !rendered.value
  rendered.value = true
  dragging.value = false
  if (!fresh) {
    progress.value = 1
    return
  }
  progress.value = 0
  if (typeof requestAnimationFrame === 'undefined') {
    progress.value = 1
    return
  }
  requestAnimationFrame(() => {
    if (my !== gen) return
    requestAnimationFrame(() => {
      if (my !== gen || !rendered.value) return
      progress.value = 1
    })
  })
}
function closeAnimated() {
  const my = ++gen
  clearTimer()
  dragging.value = false
  if (!rendered.value) {
    progress.value = 0
    return
  }
  progress.value = 0
  closeTimer = window.setTimeout(() => {
    closeTimer = 0
    if (my !== gen) return
    if (progress.value === 0) rendered.value = false
  }, SNAP_MS + 20)
}

watch(
  () => props.show,
  (v) => {
    if (v) openAnimated()
    else closeAnimated()
  },
  { immediate: true }
)

watch(rendered, (v) => {
  if (v) lock()
  else unlock()
})

/** 根据拖动结果吸附到打开/关闭，并同步双向绑定 */
function decide(moved: number, base: number, canceled: boolean) {
  if (canceled) return base >= 0.5
  const t = thresholdPx()
  if (moved >= t) return true
  if (moved <= -t) return false
  return base >= 0.5
}
function settle(open: boolean) {
  const my = ++gen
  clearTimer()
  dragging.value = false
  if (open) {
    rendered.value = true
    progress.value = 1
    if (!props.show) {
      emit('update:show', true)
      emit('open')
    }
    return
  }
  progress.value = 0
  closeTimer = window.setTimeout(() => {
    closeTimer = 0
    if (my !== gen) return
    if (progress.value === 0) rendered.value = false
  }, SNAP_MS + 20)
  if (props.show) {
    emit('update:show', false)
    emit('close')
  }
}

/* ---------------- 面板拖动（打开状态下左右拖） ---------------- */
let panelBase = 0
const panelDrag = createDrag1D({
  axis: 'x',
  // 面板里大多是按钮：保留稍大起拖距离，避免快速点按被误判成拖动
  activationDistance: 8,
  directionRatio: 1.15,
  onStart() {
    panelBase = progress.value
    clearTimer()
    dragging.value = true
    if (props.haptic) haptic('select')
  },
  onMove(delta) {
    progress.value = clamp01(panelBase + (delta * dirSign.value) / widthPx())
  },
  onEnd(delta, _ev, canceled) {
    if (!dragging.value) return
    armClickGuard()
    const moved = delta * dirSign.value
    const open = decide(moved, panelBase, canceled)
    settle(open)
  }
})

/* ---------------- 遮罩拖动（可继续拖开/拖关） ---------------- */
let maskBase = 0
const maskDrag = createDrag1D({
  axis: 'x',
  activationDistance: 5,
  directionRatio: 1.15,
  onStart() {
    maskBase = progress.value
    clearTimer()
    dragging.value = true
  },
  onMove(delta) {
    progress.value = clamp01(maskBase + (delta * dirSign.value) / widthPx())
  },
  onEnd(delta, _ev, canceled) {
    suppressClickUntil = Date.now() + 150
    if (!dragging.value) return
    armClickGuard()
    const moved = delta * dirSign.value
    const open = decide(moved, maskBase, canceled)
    settle(open)
  }
})

/* ---------------- 侧边栏外部拖动打开（全局 / 边缘） ---------------- */
let openDragBlocked = false
const openDrag = createDrag1D({
  axis: 'x',
  activationDistance: 5,
  directionRatio: 1.15,
  onStart(_ev, delta) {
    // position 可以运行时切换，所以方向每次起拖时判断
    openDragBlocked = Math.sign(delta) !== dirSign.value
    if (openDragBlocked) return
    clearTimer()
    gen++
    rendered.value = true
    progress.value = 0
    dragging.value = true
    if (props.haptic) haptic('tap')
  },
  onMove(delta) {
    if (openDragBlocked) return
    progress.value = clamp01((delta * dirSign.value) / widthPx())
  },
  onEnd(delta, _ev, canceled) {
    if (openDragBlocked) {
      openDragBlocked = false
      return
    }
    armClickGuard()
    const moved = delta * dirSign.value
    const open = !canceled && moved >= thresholdPx()
    settle(open)
  }
})

function onPanelPointerDown(ev: PointerEvent) {
  if (!props.dragClose) return
  const target = ev.target as HTMLElement | null
  if (
    target?.closest?.(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], [data-lume-no-drag]'
    )
  ) {
    return
  }
  panelDrag.start(ev)
}
function onOverlayPointerDown(ev: PointerEvent) {
  if (!props.dragClose) return
  if (ev.pointerType === 'touch') return // 触摸由全局 touch 层统一处理
  maskDrag.start(ev)
}
function onOverlayClick() {
  if (Date.now() < suppressClickUntil) return
  if (!props.closeOnOverlay) return
  if (props.show) {
    emit('update:show', false)
    emit('close')
  }
}
function onWindowPointerDown(ev: PointerEvent) {
  if (ev.pointerType === 'touch') return // 触摸由全局 touch 层统一处理
  if (ev.isPrimary === false) return
  if (ev.pointerType === 'mouse' && ev.button !== 0) return
  const target = ev.target as HTMLElement | null
  if (
    target?.closest?.(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], .lume-sidebar, [data-lume-no-sidebar-drag]'
    )
  ) {
    return
  }
  // 已打开：面板外的鼠标拖动也能关闭（遮罩自己已处理，避免重复启动）
  if (rendered.value) {
    if (!props.dragClose) return
    if (target?.closest?.('.lume-sidebar__overlay, .lume-overlay')) return
    maskDrag.start(ev)
    return
  }
  // 已关闭：外部拖动打开
  if (!props.dragOpen || props.show) return
  if (target?.closest?.('.lume-overlay')) return
  if (document.querySelector('.lume-sidebar-root')) return // 另一侧已经打开
  openDrag.start(ev)
}

/* ---------------- 全局外部触摸滑动（移植 flame-go 的 content / mask 拖动） ---------------- */
interface TouchDragState {
  identifier: number
  startX: number
  startY: number
  base: number
  /** open=侧栏关闭时从外部拉出；toggle=侧栏已打开时在外部拖动 */
  mode: 'open' | 'toggle'
  active: boolean
  lastDx: number
  lastDy: number
}
let touchDrag: TouchDragState | null = null

const IGNORE_TOUCH_TARGET =
  'input, textarea, select, [contenteditable="true"], [contenteditable=""], .lume-sidebar, .lume-overlay, [data-lume-no-sidebar-drag]'

function ignoredTouchTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return false
  return !!el.closest(IGNORE_TOUCH_TARGET)
}
function findTouch(list: TouchList, id: number): Touch | null {
  for (let i = 0; i < list.length; i++) {
    if (list[i].identifier === id) return list[i]
  }
  return null
}
function onExternalTouchStart(ev: TouchEvent) {
  if (ev.touches.length !== 1) {
    touchDrag = null
    return
  }
  const target = ev.target as HTMLElement | null
  if (ignoredTouchTarget(target)) return
  if (rendered.value) {
    // 已打开：面板外的任意位置（含遮罩 / 页面内容）横向滑动关闭或反向拉开
    if (!props.dragClose) return
    if (target?.closest?.('.lume-sidebar')) return
    touchDrag = {
      identifier: ev.touches[0].identifier,
      startX: ev.touches[0].clientX,
      startY: ev.touches[0].clientY,
      base: progress.value,
      mode: 'toggle',
      active: false,
      lastDx: 0,
      lastDy: 0
    }
    return
  }
  // 已关闭：外部任意位置向打开方向横滑即可拉出
  if (!props.dragOpen) return
  touchDrag = {
    identifier: ev.touches[0].identifier,
    startX: ev.touches[0].clientX,
    startY: ev.touches[0].clientY,
    base: 0,
    mode: 'open',
    active: false,
    lastDx: 0,
    lastDy: 0
  }
}
function releaseTouchGesture() {
  if (sidebarExternalGesture.owner === gestureOwner) sidebarExternalGesture.owner = null
}
function activateTouchDrag(st: TouchDragState) {
  // 已有其他侧围栏实例在响应这次手势：放弃
  if (sidebarExternalGesture.owner && sidebarExternalGesture.owner !== gestureOwner) {
    touchDrag = null
    return
  }
  // 从外部拉出时，如果已经有任一侧边栏打开/正在动画，交给那个实例处理
  if (st.mode === 'open' && rendered.value === false && document.querySelector('.lume-sidebar-root')) {
    touchDrag = null
    return
  }
  sidebarExternalGesture.owner = gestureOwner
  st.active = true
  clearTimer()
  if (st.mode === 'open') {
    gen++
    rendered.value = true
    progress.value = 0
  }
  dragging.value = true
  if (props.haptic) haptic('tap')
}
function onExternalTouchMove(ev: TouchEvent) {
  const st = touchDrag
  if (!st) return
  const t = findTouch(ev.touches, st.identifier)
  if (!t) return
  const dx = t.clientX - st.startX
  const dy = t.clientY - st.startY
  st.lastDx = dx
  st.lastDy = dy
  const moved = dx * dirSign.value
  if (!st.active) {
    if (st.mode === 'open') {
      if (moved > 5 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        activateTouchDrag(st)
      } else if (Math.abs(dy) > 6) {
        touchDrag = null
        return
      } else {
        return
      }
    } else {
      if (Math.abs(dx) > 5 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        activateTouchDrag(st)
      } else if (Math.abs(dy) > 6) {
        touchDrag = null
        return
      } else {
        return
      }
    }
  }
  if (!st.active) return
  if (ev.cancelable) ev.preventDefault()
  const next =
    st.mode === 'open'
      ? clamp01(moved / widthPx())
      : clamp01(st.base + moved / widthPx())
  progress.value = next
}
function onExternalTouchEnd(ev: TouchEvent) {
  const st = touchDrag
  if (!st) return
  touchDrag = null
  releaseTouchGesture()
  if (!st.active) return
  const t = findTouch(ev.changedTouches, st.identifier)
  const dx = t ? t.clientX - st.startX : st.lastDx
  const moved = dx * dirSign.value
  suppressClickUntil = Date.now() + 150
  armClickGuard()
  settle(decide(moved, st.base, false))
}
function onExternalTouchCancel() {
  const st = touchDrag
  if (!st) return
  touchDrag = null
  releaseTouchGesture()
  if (!st.active) return
  armClickGuard()
  settle(decide(st.lastDx * dirSign.value, st.base, true))
}

/* ---------------- 全局快捷键 ---------------- */
const effectiveShortcut = computed<string>(() => {
  const raw = props.shortcut === undefined ? ui.config.sidebarShortcut ?? '/' : props.shortcut
  return raw === false ? '' : String(raw)
})
function isEditableTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return false
  return !!el.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
}
function onKeydown(ev: KeyboardEvent) {
  const key = effectiveShortcut.value
  if (!key || ev.defaultPrevented || ev.isComposing) return
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return
  if (props.shortcutIgnoreInput && isEditableTarget(ev.target)) return
  const matched =
    key.length === 1 ? ev.key.toLowerCase() === key.toLowerCase() : ev.key === key
  if (!matched) return
  ev.preventDefault()
  if (props.show) {
    emit('update:show', false)
    emit('close')
  } else {
    emit('update:show', true)
    emit('open')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('pointerdown', onWindowPointerDown, true)
  // 触摸用原生 touch 事件（非 passive 的 touchmove），才能像 flame-go 一样
  // 在横向拖动时真正 preventDefault，避免页面/列表跟着滚。
  document.addEventListener('touchstart', onExternalTouchStart, { capture: true, passive: true })
  document.addEventListener('touchmove', onExternalTouchMove, { capture: true, passive: false })
  document.addEventListener('touchend', onExternalTouchEnd, { capture: true })
  document.addEventListener('touchcancel', onExternalTouchCancel, { capture: true })
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('pointerdown', onWindowPointerDown, true)
  document.removeEventListener('touchstart', onExternalTouchStart, { capture: true })
  document.removeEventListener('touchmove', onExternalTouchMove, { capture: true })
  document.removeEventListener('touchend', onExternalTouchEnd, { capture: true })
  document.removeEventListener('touchcancel', onExternalTouchCancel, { capture: true })
  releaseTouchGesture()
  panelDrag.destroy()
  maskDrag.destroy()
  openDrag.destroy()
  removeClickGuard()
  clearTimer()
  unlock()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="rendered"
      class="lume-sidebar-root"
      :class="{ 'lume-sidebar-root--closing': !show && !dragging && progress < 1 }"
    >
      <div
        v-if="overlay"
        class="lume-sidebar__overlay"
        :class="{ 'lume-sidebar__overlay--dragging': dragging }"
        :style="overlayStyle"
        @click="onOverlayClick"
        @pointerdown="onOverlayPointerDown"
      />
      <aside
        ref="panelRef"
        class="lume-sidebar"
        :class="[
          `lume-sidebar--${position}`,
          {
            'lume-sidebar--glass': glassOn,
            'lume-sidebar--padded': padded,
            'lume-sidebar--dragging': dragging
          }
        ]"
        :style="panelStyle"
        role="dialog"
        aria-modal="true"
        :aria-label="title || '侧边栏'"
        @pointerdown="onPanelPointerDown"
      >
        <div v-if="title" class="lume-sidebar__title">{{ title }}</div>
        <slot />
      </aside>
    </div>

  </Teleport>
</template>

<style scoped>
.lume-sidebar__overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: var(--lume-mask);
  transition: opacity var(--lume-dur) var(--lume-ease),
    -webkit-backdrop-filter var(--lume-dur) var(--lume-ease),
    backdrop-filter var(--lume-dur) var(--lume-ease);
  touch-action: none;
}
.lume-sidebar__overlay--dragging {
  transition: none;
}
/* 关闭动画期间立刻放行点击，避免遮罩/面板残留挡住后面的按钮 */
.lume-sidebar-root--closing .lume-sidebar__overlay,
.lume-sidebar-root--closing .lume-sidebar {
  pointer-events: none;
}
.lume-sidebar {
  position: fixed;
  top: 0;
  bottom: 0;
  z-index: 1001;
  display: flex;
  flex-direction: column;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  background: var(--lume-surface);
  color: var(--lume-text);
  border: 1px solid var(--lume-border);
  box-shadow: 0 0 40px rgba(0, 0, 0, 0.28);
  transition: transform var(--lume-dur) var(--lume-ease),
    -webkit-backdrop-filter var(--lume-dur) var(--lume-ease),
    backdrop-filter var(--lume-dur) var(--lume-ease);
  touch-action: pan-y;
  will-change: transform, backdrop-filter;
}
.lume-sidebar--padded {
  /* 与 flame-go SidebarPanel 的间距保持一致 */
  padding: 18px 12px 14px;
  padding-top: calc(18px + env(safe-area-inset-top));
  padding-bottom: calc(14px + env(safe-area-inset-bottom));
}
.lume-sidebar--left {
  left: 0;
  border-left: 0;
  border-radius: 0 var(--lume-radius-lg) var(--lume-radius-lg) 0;
}
.lume-sidebar--right {
  right: 0;
  border-right: 0;
  border-radius: var(--lume-radius-lg) 0 0 var(--lume-radius-lg);
}
.lume-sidebar--glass {
  background: color-mix(in srgb, var(--lume-surface) var(--lume-glass-ratio), transparent);
  -webkit-backdrop-filter: blur(var(--lume-glass-blur-strong)) saturate(180%);
  backdrop-filter: blur(var(--lume-glass-blur-strong)) saturate(180%);
}
.lume-sidebar--dragging {
  transition: none;
}
@supports not ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px))) {
  .lume-sidebar--glass {
    background: var(--lume-surface);
  }
}
.lume-sidebar__title {
  font-weight: 600;
  margin-bottom: 10px;
}

</style>
