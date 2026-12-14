<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { haptic } from '../haptics'

/**
 * AppSortable —— 一维排序拖动
 * 用于列表 / 侧边栏条目在单轴（默认纵向 y，也支持横向 x）上拖动交换顺序。
 * 交互参考 flame-go SidebarPanel：
 *  - 鼠标：移动超过阈值即开始拖动
 *  - 触摸：默认长按 420ms 后开始拖动（避免与列表滚动冲突），可参数化
 *  - 拖动中：其他条目让位，虚线占位框提示目标位置，跟随层（ghost）贴手移动
 */
const props = withDefaults(
  defineProps<{
    axis?: 'y' | 'x'
    /** 对象数组时的唯一键字段，默认 id；原始值数组直接用值本身 */
    itemKey?: string
    /** 触摸长按启动时间（ms），默认 420；0 表示立即可以拖 */
    longPress?: number
    /** 开始拖动的最小位移（px） */
    threshold?: number
    disabled?: boolean
    haptic?: boolean
    /** 拖动中的跟随浮层 */
    ghost?: boolean
    /** 目标位置虚线占位框 */
    placeholder?: boolean
    /** 虚线框圆角（任意 CSS 长度，默认跟随 Lume 小圆角 token） */
    placeholderRadius?: string
    /** 虚线框描边线型（默认 1.5px dashed） */
    placeholderBorder?: string
    /** 虚线框描边颜色 */
    placeholderColor?: string
    /** 虚线框背景色 */
    placeholderBackground?: string
    /** 跟随浮层层级 */
    ghostZIndex?: number
    /** 条目间距（数字按 px 处理） */
    gap?: string | number
    /** 虚线框跨过一个位置时震动一下 */
    hapticOnSlotChange?: boolean
  }>(),
  {
    axis: 'y',
    itemKey: 'id',
    longPress: 420,
    threshold: 5,
    disabled: false,
    haptic: true,
    ghost: true,
    placeholder: true,
    placeholderRadius: 'var(--lume-radius-sm)',
    placeholderBorder: '1.5px dashed',
    placeholderColor: 'color-mix(in srgb, var(--lume-primary) 62%, var(--lume-border))',
    placeholderBackground: 'color-mix(in srgb, var(--lume-primary) 6%, var(--lume-surface))',
    gap: '4px',
    ghostZIndex: 2000,
    hapticOnSlotChange: true
  }
)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SortItem = any

const items = defineModel<SortItem[]>({ default: () => [] })
const emit = defineEmits<{
  (e: 'reorder', items: SortItem[], from: number, to: number): void
  (e: 'dragstart', item: SortItem, index: number): void
  (e: 'dragend', item: SortItem, from: number, to: number): void
  (e: 'longpress', item: SortItem, index: number): void
}>()

const listRef = ref<HTMLElement | null>(null)

const rootStyle = computed<Record<string, string>>(() => {
  const gap = typeof props.gap === 'number' ? `${props.gap}px` : props.gap
  return { gap }
})

function getKey(item: SortItem, index: number): string | number {
  if (item && typeof item === 'object' && props.itemKey in item) {
    const k = item[props.itemKey]
    if (typeof k === 'string' || typeof k === 'number') return k
  }
  if (typeof item === 'string' || typeof item === 'number') return item
  return index
}

interface SlotRect {
  start: number
  end: number
  center: number
}

interface DragState {
  pointerId: number
  pointerType: string
  item: SortItem
  from: number
  slot: number
  offsetMain: number
  itemMainSize: number
  step: number
  slots: SlotRect[]
  ghostMain: number
  ghostLeft: number
  ghostTop: number
  ghostWidth: number
  ghostHeight: number
  listLeft: number
  listTop: number
  listWidth: number
  listHeight: number
}

interface PressState {
  pointerId: number
  pointerType: string
  item: SortItem
  index: number
  startX: number
  startY: number
  ready: boolean
}

const drag = ref<DragState | null>(null)

let press: PressState | null = null
let pressTimer = 0
let clickGuardTimer = 0
let clickGuard: ((ev: MouseEvent) => void) | null = null
let clickPointerClear: (() => void) | null = null

function isY() {
  return props.axis === 'y'
}

function placeholderStyle(): Record<string, string> {
  const d = drag.value
  if (!d) return {}
  const slot = d.slots[d.slot]
  if (!slot) return {}
  const out: Record<string, string> = {
    position: 'absolute',
    pointerEvents: 'none',
    zIndex: '1',
    boxSizing: 'border-box',
    border: `${props.placeholderBorder} ${props.placeholderColor}`,
    borderRadius: props.placeholderRadius,
    background: props.placeholderBackground
  }
  if (isY()) {
    out.left = `${d.ghostLeft - d.listLeft}px`
    out.width = `${d.ghostWidth}px`
    out.top = `${slot.start - d.listTop}px`
    out.height = `${d.itemMainSize}px`
  } else {
    out.top = `${d.ghostTop - d.listTop}px`
    out.height = `${d.ghostHeight}px`
    out.left = `${slot.start - d.listLeft}px`
    out.width = `${d.itemMainSize}px`
  }
  return out
}

function itemStyle(index: number): Record<string, string> {
  const d = drag.value
  if (!d) return {}
  const out: Record<string, string> = {}
  const from = d.from
  const to = d.slot
  const step = d.step
  if (index !== from) {
    if (to > from && index > from && index <= to) {
      out.transform = isY() ? `translateY(${-step}px)` : `translateX(${-step}px)`
    } else if (to < from && index >= to && index < from) {
      out.transform = isY() ? `translateY(${step}px)` : `translateX(${step}px)`
    }
  }
  if (index === from) {
    out.opacity = '0'
    out.pointerEvents = 'none'
  }
  return out
}

function ghostStyle(): Record<string, string> {
  const d = drag.value
  if (!d) return {}
  const z = String(props.ghostZIndex)
  if (isY()) {
    return {
      left: `${d.ghostLeft}px`,
      top: `${d.ghostMain}px`,
      width: `${d.ghostWidth}px`,
      height: `${d.ghostHeight}px`,
      zIndex: z
    }
  }
  return {
    left: `${d.ghostMain}px`,
    top: `${d.ghostTop}px`,
    width: `${d.ghostWidth}px`,
    height: `${d.ghostHeight}px`,
    zIndex: z
  }
}

function stopPressTimer() {
  if (pressTimer) {
    clearTimeout(pressTimer)
    pressTimer = 0
  }
}
function removeWindowListeners() {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerCancel)
}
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
// 拖完松手时吞掉浏览器补发的那一次 click，随后迅速放开，避免影响连续快速点击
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

function cancelPendingPress() {
  stopPressTimer()
  press = null
  removeWindowListeners()
  removeClickGuard()
}

function onItemPointerDown(ev: PointerEvent, index: number) {
  if (props.disabled) return
  if (ev.isPrimary === false) return
  if (ev.pointerType === 'mouse' && ev.button !== 0) return
  const target = ev.target as HTMLElement | null
  if (
    target?.closest?.(
      'input, textarea, select, [contenteditable="true"], [contenteditable=""], [data-lume-no-sort]'
    )
  ) {
    return
  }
  const item = items.value[index]
  if (item === undefined) return
  stopPressTimer()
  removeWindowListeners()
  removeClickGuard()
  press = {
    pointerId: ev.pointerId,
    pointerType: ev.pointerType,
    item,
    index,
    startX: ev.clientX,
    startY: ev.clientY,
    ready: false
  }
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerCancel)

  if (ev.pointerType === 'touch') {
    if (props.longPress <= 0) {
      press.ready = true
      return
    }
    pressTimer = window.setTimeout(() => {
      pressTimer = 0
      if (!press || drag.value) return
      press.ready = true
      if (props.haptic) haptic('long')
    }, props.longPress)
  }
}

function onWindowPointerMove(ev: PointerEvent) {
  if (press && ev.pointerId === press.pointerId) {
    const dx = ev.clientX - press.startX
    const dy = ev.clientY - press.startY
    const main = isY() ? dy : dx
    const cross = isY() ? dx : dy
    const absMain = Math.abs(main)
    const absCross = Math.abs(cross)

    if (press.pointerType === 'touch') {
      if (!press.ready) {
        // 长按计时未完成：移动视为滚动 / 普通滑动，取消本次按压
        if (Math.abs(dx) > 9 || Math.abs(dy) > 9) cancelPendingPress()
        return
      }
      // 长按已就绪：只接受主轴拖动
      if (absCross > 14 && absCross > absMain * 1.2) {
        cancelPendingPress()
        return
      }
      if (absMain > Math.max(2, props.threshold) && absMain >= absCross * 0.8) {
        startDrag(ev)
      }
      return
    }

    // 鼠标：主轴位移超过阈值即拖
    if (absMain > props.threshold && absMain >= absCross * 0.8) {
      startDrag(ev)
    }
    return
  }
  if (drag.value && ev.pointerId === drag.value.pointerId) {
    moveDrag(ev)
  }
}

function startDrag(ev: PointerEvent) {
  if (!press || drag.value || !listRef.value) return
  const listEl = listRef.value
  const itemEls = Array.from(listEl.querySelectorAll<HTMLElement>(':scope > .lume-sortable__item'))
  const rects = itemEls.map((el) => el.getBoundingClientRect())
  const rect = rects[press.index]
  if (!rect) return
  const listRect = listEl.getBoundingClientRect()
  const y = isY()
  const mainStart = y ? rect.top : rect.left
  const mainSize = y ? rect.height : rect.width
  const pointerMain = y ? ev.clientY : ev.clientX
  const offsetMain = Math.max(0, Math.min(mainSize, pointerMain - mainStart))
  const step =
    rects.length > 1
      ? y
        ? rects[1].top - rects[0].top
        : rects[1].left - rects[0].left
      : mainSize

  const slots: SlotRect[] = rects.map((r) => {
    const start = y ? r.top : r.left
    const end = y ? r.bottom : r.right
    return { start, end, center: (start + end) / 2 }
  })

  const started = press
  press = null
  stopPressTimer()
  if (props.haptic) haptic('select')

  drag.value = {
    pointerId: started.pointerId,
    pointerType: started.pointerType,
    item: started.item,
    from: started.index,
    slot: started.index,
    offsetMain,
    itemMainSize: mainSize,
    step,
    slots,
    ghostMain: mainStart,
    ghostLeft: rect.left,
    ghostTop: rect.top,
    ghostWidth: rect.width,
    ghostHeight: rect.height,
    listLeft: listRect.left,
    listTop: listRect.top,
    listWidth: listRect.width,
    listHeight: listRect.height
  }
  emit('dragstart', started.item, started.index)
  moveDrag(ev)
}

function moveDrag(ev: PointerEvent) {
  const d = drag.value
  if (!d) return
  const y = isY()
  const pointerMain = y ? ev.clientY : ev.clientX
  const minStart = d.slots[0].start
  const maxStart = d.slots[d.slots.length - 1].end - d.itemMainSize
  const pos = Math.max(minStart, Math.min(maxStart, pointerMain - d.offsetMain))
  d.ghostMain = pos
  const center = pos + d.itemMainSize / 2
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < d.slots.length; i++) {
    const dist = Math.abs(center - d.slots[i].center)
    if (dist < bestDist) {
      bestDist = dist
      best = i
    }
  }
  if (best !== d.slot) {
    d.slot = best
    if (props.haptic && props.hapticOnSlotChange) haptic('select')
  }
}

function finishDrag(canceled: boolean) {
  const d = drag.value
  if (!d) return
  const { from, slot, item } = d
  drag.value = null
  removeWindowListeners()
  if (!canceled && slot !== from) {
    const next = items.value.slice()
    const [moved] = next.splice(from, 1)
    next.splice(slot, 0, moved)
    items.value = next
    emit('reorder', next, from, slot)
    emit('dragend', item, from, slot)
  } else {
    emit('dragend', item, from, from)
  }
  armClickGuard()
}

function onWindowPointerUp(ev: PointerEvent) {
  if (press && ev.pointerId === press.pointerId) {
    const p = press
    press = null
    stopPressTimer()
    removeWindowListeners()
    if (p.ready) {
      armClickGuard()
      emit('longpress', p.item, p.index)
    }
    return
  }
  if (drag.value && ev.pointerId === drag.value.pointerId) {
    finishDrag(false)
  }
}

function onWindowPointerCancel(ev: PointerEvent) {
  if (press && ev.pointerId === press.pointerId) {
    cancelPendingPress()
    return
  }
  if (drag.value && ev.pointerId === drag.value.pointerId) {
    finishDrag(true)
  }
}

// 长按就绪或拖动中接管触摸移动：不滚动列表、不触发外层抽屉手势
function onContainerTouchMove(ev: TouchEvent) {
  if (!drag.value && !(press && press.ready)) return
  if (ev.cancelable) ev.preventDefault()
  ev.stopPropagation()
}

function onMountedHook() {
  listRef.value?.addEventListener('touchmove', onContainerTouchMove, { passive: false })
}
onMounted(onMountedHook)

watch(
  () => props.disabled,
  (v) => {
    if (v) {
      cancelPendingPress()
      if (drag.value) {
        drag.value = null
        removeWindowListeners()
      }
    }
  }
)

onBeforeUnmount(() => {
  stopPressTimer()
  drag.value = null
  press = null
  removeWindowListeners()
  removeClickGuard()
  listRef.value?.removeEventListener('touchmove', onContainerTouchMove)
})
</script>

<template>
  <div
    ref="listRef"
    class="lume-sortable"
    :class="[`lume-sortable--${axis}`, { 'lume-sortable--active': !!drag }]"
    :style="rootStyle"
  >
    <div
      v-if="drag && placeholder"
      class="lume-sortable__placeholder"
      :style="placeholderStyle()"
      aria-hidden="true"
    />
    <div
      v-for="(item, i) in items"
      :key="getKey(item, i)"
      class="lume-sortable__item"
      :style="itemStyle(i)"
      :data-sort-key="getKey(item, i)"
      @pointerdown="onItemPointerDown($event, i)"
    >
      <slot :item="item" :index="i" :dragging="drag?.from === i" />
    </div>

    <!-- 放在根节点内部：保持 AppSortable 单根节点，外部传入的 class/style 才能落到 .lume-sortable 上 -->
    <Teleport to="body">
      <div
        v-if="drag && ghost"
        class="lume-sortable__ghost"
        :style="ghostStyle()"
        aria-hidden="true"
      >
        <slot :item="drag.item" :index="drag.from" :dragging="true" />
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.lume-sortable {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.lume-sortable--x {
  flex-direction: row;
  align-items: stretch;
}
.lume-sortable__item {
  position: relative;
  min-width: 0;
  transition: transform var(--lume-dur-fast) var(--lume-ease), opacity var(--lume-dur-fast) var(--lume-ease);
  will-change: transform;
}
.lume-sortable__placeholder {
  transition: top var(--lume-dur-fast) var(--lume-ease), left var(--lume-dur-fast) var(--lume-ease),
    width var(--lume-dur-fast) var(--lume-ease), height var(--lume-dur-fast) var(--lume-ease);
}
.lume-sortable__ghost {
  position: fixed;
  z-index: 2000;
  box-sizing: border-box;
  pointer-events: none;
  will-change: left, top;
  border-radius: var(--lume-radius);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
}
.lume-sortable__ghost > :deep(*) {
  width: 100%;
}
</style>
