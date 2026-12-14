<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useLume } from '../plugin'
import { haptic } from '../haptics'
import { vRipple } from '../directives'
import AppButton from './AppButton.vue'
import { activeDropdown, type DropdownItem, type DropdownPlacement } from '../dropdown'

const props = withDefaults(
  defineProps<{
    /** 菜单项数据；也可以用 #menu 插槽完全自定义内容 */
    items?: DropdownItem[]
    /** 弹出方向：auto 自动（默认，空间不足自动上下翻转并水平避让）；也可显式指定 */
    placement?: DropdownPlacement
    /** 菜单与触发元素的间距（px） */
    offset?: number
    /** 菜单与视口边缘的最小留白（px） */
    gutter?: number
    /** 菜单最小宽度（px） */
    minWidth?: number | string
    /** 菜单最大宽度（任意 CSS 长度，默认由视口自动限制） */
    maxWidth?: number | string
    /** 菜单最大高度（px 或 CSS 长度；超出滚动，默认 320px） */
    maxHeight?: number | string
    /** 菜单宽度至少与触发器同宽 */
    matchTriggerWidth?: boolean
    /** 选中后关闭菜单 */
    closeOnSelect?: boolean
    /** 点击菜单和触发器外部关闭 */
    closeOnOutside?: boolean
    /** 按 Esc 关闭 */
    closeOnEsc?: boolean
    disabled?: boolean
    /** 毛玻璃；默认跟随全局 */
    glass?: boolean
    /** 选中/打开时的触感震动 */
    haptic?: boolean
    /** 触发器容器占满整行 */
    block?: boolean
    /** Teleport 目标 */
    teleport?: string | HTMLElement
    /** 菜单层级 */
    zIndex?: number
    /** 无数据时的空状态文案 */
    emptyText?: string
    /** 默认触发器文字（未使用 #trigger 插槽时） */
    label?: string
    /** 菜单无障碍名称 */
    ariaLabel?: string
  }>(),
  {
    items: () => [],
    placement: 'auto',
    offset: 6,
    gutter: 8,
    minWidth: 160,
    maxWidth: '',
    maxHeight: 320,
    matchTriggerWidth: true,
    closeOnSelect: true,
    closeOnOutside: true,
    closeOnEsc: true,
    disabled: false,
    glass: undefined,
    haptic: true,
    block: false,
    teleport: 'body',
    zIndex: 1200,
    emptyText: '暂无选项',
    label: '菜单',
    ariaLabel: '菜单'
  }
)

const emit = defineEmits<{
  (e: 'select', item: DropdownItem, index: number): void
  (e: 'open'): void
  (e: 'close'): void
}>()

const open = defineModel<boolean>('open', { default: false })
const model = defineModel<string | number | null>({ default: null })

const ui = useLume()
const triggerRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const positioned = ref(false)
const menuStyle = ref<Record<string, string>>({})
const isTop = ref(false)
const effectiveGlass = computed(() => props.glass ?? ui.config.glass)

let listenersAttached = false
let pendingFocus: 'first' | 'last' | null = null

function toNumber(value: number | string | undefined, fallback: number) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  if (typeof value === 'string') {
    const n = parseFloat(value)
    if (Number.isFinite(n)) return n
  }
  return fallback
}

function isDivider(item: DropdownItem) {
  return item.divider === true || item.type === 'divider'
}
function isHeading(item: DropdownItem) {
  return item.heading === true || item.type === 'heading'
}
function itemValue(item: DropdownItem): string | number | undefined {
  if (item.value !== undefined) return item.value
  if (item.key !== undefined) return item.key
  return item.label
}
function isItemActive(item: DropdownItem) {
  if (item.active !== undefined) return item.active
  const v = itemValue(item)
  return v !== undefined && model.value !== null && v === model.value
}

/* ---------------- 开关 ---------------- */
function openMenu(focus: 'first' | 'last' | null = null) {
  if (props.disabled || open.value) return
  pendingFocus = focus
  open.value = true
}
function closeMenu(restoreFocus = false) {
  if (!open.value) return
  open.value = false
  if (restoreFocus) {
    nextTick(() => {
      const root = triggerRef.value
      if (!root) return
      const el =
        root.querySelector<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        ) || root
      el.focus?.({ preventScroll: true })
    })
  }
}
function toggleMenu() {
  if (props.disabled) return
  if (open.value) closeMenu()
  else openMenu()
}

const closeFromGlobal = () => closeMenu()
const closeFromActive = () => closeMenu()

/* ---------------- 定位 ---------------- */
function updatePosition() {
  if (!open.value) return
  const trigger = triggerRef.value
  if (!trigger) return
  const rect = trigger.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const gutter = Math.max(0, props.gutter)
  const offset = Math.max(0, props.offset)

  // 触发器滚出视口：直接收起
  if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) {
    closeMenu()
    return
  }

  const menu = menuRef.value
  const maxWidthViewport = Math.max(0, vw - gutter * 2)
  const minWidthProp = Math.max(0, toNumber(props.minWidth, 0))
  const desiredMinWidth = props.matchTriggerWidth
    ? Math.max(minWidthProp, rect.width)
    : minWidthProp
  const menuW = Math.max(
    menu?.offsetWidth || 0,
    Math.min(desiredMinWidth, maxWidthViewport)
  )
  const naturalH = menu?.scrollHeight || 0
  const maxHeightProp = Math.max(1, toNumber(props.maxHeight, 320))

  const spaceBelow = Math.max(0, vh - rect.bottom - offset - gutter)
  const spaceAbove = Math.max(0, rect.top - offset - gutter)
  const placement = props.placement
  const preferTop = placement.startsWith('top')
  const needH = Math.min(naturalH || maxHeightProp, maxHeightProp)

  let placeTop = preferTop
  if (preferTop) {
    if (spaceAbove < needH && spaceBelow > spaceAbove) placeTop = false
  } else if (spaceBelow < needH && spaceAbove > spaceBelow) {
    placeTop = true
  }

  let avail = placeTop ? spaceAbove : spaceBelow
  // 视口极矮时两边空间都不够：至少保留可用的滚动高度，避免菜单被压成一条线
  if (avail < 80) {
    avail = Math.max(avail, Math.min(maxHeightProp, Math.max(0, vh - gutter * 2)))
  }
  const maxH = Math.max(0, Math.min(maxHeightProp, avail))
  const menuH = Math.min(naturalH || maxH, maxH)

  let left = rect.left
  if (placement.endsWith('end')) {
    left = rect.right - menuW
  } else if (placement === 'bottom' || placement === 'top') {
    left = rect.left + (rect.width - menuW) / 2
  } else if (placement === 'auto') {
    // 自动：默认左对齐；右侧放不下且右侧对齐能放下时改为右对齐
    left = rect.left
    if (left + menuW > vw - gutter && rect.right - menuW >= gutter) {
      left = rect.right - menuW
    }
  }
  left = Math.min(Math.max(gutter, left), Math.max(gutter, vw - gutter - menuW))

  let top: number
  if (placeTop) {
    top = Math.max(gutter, rect.top - offset - menuH)
  } else {
    top = Math.min(rect.bottom + offset, Math.max(gutter, vh - gutter - menuH))
  }
  top = Math.max(gutter, top)

  const minWidthCss = Math.min(desiredMinWidth, maxWidthViewport)
  const style: Record<string, string> = {
    position: 'fixed',
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    zIndex: String(props.zIndex),
    maxHeight: `${Math.floor(maxH)}px`,
    maxWidth: props.maxWidth !== '' ? `min(${typeof props.maxWidth === 'number' ? `${props.maxWidth}px` : props.maxWidth}, ${maxWidthViewport}px)` : `${maxWidthViewport}px`
  }
  if (minWidthCss > 0) style.minWidth = `${Math.round(minWidthCss)}px`

  menuStyle.value = style
  isTop.value = placeTop
}

/* ---------------- 全局事件 ---------------- */
function getMenuItems(): HTMLElement[] {
  const menu = menuRef.value
  if (!menu) return []
  return Array.from(
    menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not(:disabled):not([aria-disabled="true"]), [data-lume-dropdown-item]:not(:disabled):not([aria-disabled="true"])'
    )
  ).filter((el, i, arr) => arr.indexOf(el) === i)
}
function focusMenuItem(which: 'first' | 'last') {
  const nodes = getMenuItems()
  if (!nodes.length) return
  const el = which === 'first' ? nodes[0] : nodes[nodes.length - 1]
  el.focus({ preventScroll: true })
}
function onDocPointerDown(ev: PointerEvent) {
  if (!props.closeOnOutside) return
  const target = ev.target as Node | null
  if (!target) return
  if (triggerRef.value?.contains(target) || menuRef.value?.contains(target)) return
  closeMenu()
}
function onDocKeydown(ev: KeyboardEvent) {
  if (!open.value) return
  if (ev.defaultPrevented || ev.isComposing) return
  if (ev.key === 'Escape') {
    if (!props.closeOnEsc) return
    ev.preventDefault()
    closeMenu(true)
    return
  }
  if (ev.key === 'Tab') {
    closeMenu()
    return
  }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Home' || ev.key === 'End') {
    const nodes = getMenuItems()
    if (!nodes.length) return
    ev.preventDefault()
    const current = document.activeElement as HTMLElement | null
    let index = current ? nodes.indexOf(current) : -1
    if (ev.key === 'Home') index = 0
    else if (ev.key === 'End') index = nodes.length - 1
    else if (index < 0) index = ev.key === 'ArrowDown' ? 0 : nodes.length - 1
    else index = (index + (ev.key === 'ArrowDown' ? 1 : -1) + nodes.length) % nodes.length
    nodes[index]?.focus({ preventScroll: true })
  }
}
function onViewportChange(ev?: Event) {
  if (!open.value) return
  if (
    ev &&
    ev.type === 'scroll' &&
    ev.target instanceof Node &&
    menuRef.value?.contains(ev.target)
  ) {
    return
  }
  updatePosition()
}
function attachGlobal() {
  if (listenersAttached || typeof window === 'undefined') return
  listenersAttached = true
  document.addEventListener('pointerdown', onDocPointerDown, true)
  document.addEventListener('keydown', onDocKeydown)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
}
function detachGlobal() {
  if (!listenersAttached || typeof window === 'undefined') return
  listenersAttached = false
  document.removeEventListener('pointerdown', onDocPointerDown, true)
  document.removeEventListener('keydown', onDocKeydown)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
}

function handleOpen() {
  if (props.disabled) {
    open.value = false
    return
  }
  if (activeDropdown.close && activeDropdown.close !== closeFromActive) {
    activeDropdown.close()
  }
  activeDropdown.close = closeFromActive
  attachGlobal()
  positioned.value = false
  emit('open')
  nextTick(() => {
    if (!open.value) return
    updatePosition()
    positioned.value = true
    if (pendingFocus) {
      focusMenuItem(pendingFocus)
      pendingFocus = null
    }
    if (typeof requestAnimationFrame !== 'undefined') {
      requestAnimationFrame(() => {
        if (open.value) updatePosition()
      })
    }
  })
}
function handleClose() {
  if (activeDropdown.close === closeFromActive) activeDropdown.close = null
  detachGlobal()
  pendingFocus = null
  emit('close')
}

watch(open, (v) => {
  if (v) handleOpen()
  else handleClose()
})
watch(
  () => props.disabled,
  (v) => {
    if (v) closeMenu()
  }
)
watch(
  () => props.items,
  () => {
    if (open.value) nextTick(updatePosition)
  },
  { deep: true }
)
watch(
  () => [
    props.placement,
    props.offset,
    props.gutter,
    props.minWidth,
    props.maxWidth,
    props.maxHeight,
    props.matchTriggerWidth,
    props.zIndex
  ],
  () => {
    if (open.value) updatePosition()
  }
)

/* ---------------- 触发器交互 ---------------- */
function onTriggerClick(ev: MouseEvent) {
  if (props.disabled) return
  // 触发器里的禁用按钮等不响应
  const target = ev.target as HTMLElement | null
  if (target?.closest?.('[data-lume-dropdown-ignore]')) return
  toggleMenu()
}
function onTriggerKeydown(ev: KeyboardEvent) {
  if (props.disabled) return
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault()
    const which = ev.key === 'ArrowDown' ? 'first' : 'last'
    if (open.value) focusMenuItem(which)
    else openMenu(which)
  } else if (ev.key === 'Escape' && open.value) {
    ev.preventDefault()
    closeMenu(true)
  }
}

/* ---------------- 菜单项 ---------------- */
function onItemClick(item: DropdownItem, index: number) {
  if (item.disabled || isDivider(item) || isHeading(item)) return
  if (props.haptic) haptic(item.danger ? 'warning' : 'tap')
  const value = itemValue(item)
  if (value !== undefined) model.value = value
  emit('select', item, index)
  if (props.closeOnSelect) closeMenu(true)
}

function onAfterLeave() {
  positioned.value = false
}

onMounted(() => {
  if (open.value) handleOpen()
})
onBeforeUnmount(() => {
  detachGlobal()
  if (activeDropdown.close === closeFromActive) activeDropdown.close = null
})

defineExpose({
  open: (focus: 'first' | 'last' | null = null) => openMenu(focus),
  close: () => closeMenu(),
  toggle: toggleMenu
})
</script>

<template>
  <div
    ref="triggerRef"
    class="lume-dropdown"
    :class="{
      'lume-dropdown--open': open,
      'lume-dropdown--block': block,
      'lume-dropdown--disabled': disabled
    }"
    aria-haspopup="menu"
    :aria-expanded="open ? 'true' : 'false'"
    @click="onTriggerClick"
    @keydown="onTriggerKeydown"
  >
    <slot
      name="trigger"
      :open="open"
      :toggle="toggleMenu"
      :close="closeMenu"
      :disabled="disabled"
    >
      <AppButton :disabled="disabled" :block="block">{{ label }}</AppButton>
    </slot>

    <Teleport :to="teleport">
      <Transition name="lume-dropdown" @after-leave="onAfterLeave">
        <div
          v-if="open"
          ref="menuRef"
          class="lume-dropdown__menu"
          :class="{
            'lume-dropdown__menu--glass': effectiveGlass,
            'lume-dropdown__menu--top': isTop
          }"
          :style="{ ...menuStyle, visibility: positioned ? 'visible' : 'hidden' }"
          role="menu"
          :aria-label="ariaLabel"
        >
          <slot name="menu" :close="closeMenu" :open="open">
            <template v-if="items.length">
              <template v-for="(item, i) in items" :key="item.key ?? i">
                <div v-if="isDivider(item)" class="lume-dropdown__divider" role="separator" />
                <div v-else-if="isHeading(item)" class="lume-dropdown__heading">
                  {{ item.label }}
                </div>
                <button
                  v-else
                  v-ripple
                  type="button"
                  class="lume-dropdown__item"
                  :class="{
                    'lume-dropdown__item--danger': item.danger,
                    'lume-dropdown__item--active': isItemActive(item)
                  }"
                  role="menuitem"
                  :disabled="item.disabled"
                  :aria-disabled="item.disabled ? 'true' : 'false'"
                  :aria-current="isItemActive(item) ? 'true' : undefined"
                  data-lume-dropdown-item
                  @click="onItemClick(item, i)"
                >
                  <slot
                    name="item"
                    :item="item"
                    :index="i"
                    :active="isItemActive(item)"
                    :disabled="!!item.disabled"
                  >
                    <span class="lume-dropdown__check" aria-hidden="true">
                      {{ isItemActive(item) ? '✓' : '' }}
                    </span>
                    <span class="lume-dropdown__body">
                      <span class="lume-dropdown__label">{{ item.label }}</span>
                      <span v-if="item.description" class="lume-dropdown__desc">
                        {{ item.description }}
                      </span>
                    </span>
                    <span v-if="item.shortcut" class="lume-dropdown__shortcut">
                      {{ item.shortcut }}
                    </span>
                  </slot>
                </button>
              </template>
            </template>
            <div v-else class="lume-dropdown__empty">{{ emptyText }}</div>
          </slot>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.lume-dropdown {
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  max-width: 100%;
}
.lume-dropdown--block {
  display: flex;
  width: 100%;
}
.lume-dropdown--disabled {
  cursor: not-allowed;
}
.lume-dropdown__menu {
  box-sizing: border-box;
  padding: 6px;
  background: var(--lume-surface);
  color: var(--lume-text);
  border: 1px solid var(--lume-border);
  border-radius: var(--lume-radius);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  outline: none;
  transform-origin: top center;
  will-change: opacity, transform;
}
.lume-dropdown__menu--top {
  transform-origin: bottom center;
}
.lume-dropdown__menu--glass {
  background: color-mix(in srgb, var(--lume-surface) var(--lume-glass-ratio), transparent);
  -webkit-backdrop-filter: blur(var(--lume-glass-blur-strong)) saturate(180%);
  backdrop-filter: blur(var(--lume-glass-blur-strong)) saturate(180%);
}
@supports not ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px))) {
  .lume-dropdown__menu--glass {
    background: var(--lume-surface);
  }
}
.lume-dropdown__item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  box-sizing: border-box;
  padding: 7px 10px;
  border: 0;
  border-radius: var(--lume-radius-sm);
  background: transparent;
  color: var(--lume-text);
  font: inherit;
  font-size: var(--lume-font);
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
  transition: background var(--lume-dur-fast) var(--lume-ease),
    color var(--lume-dur-fast) var(--lume-ease);
}
.lume-dropdown__item:hover:not(:disabled),
.lume-dropdown__item:focus-visible {
  background: var(--lume-surface-2);
  outline: none;
}
.lume-dropdown__item:active:not(:disabled) {
  background: var(--lume-border);
}
.lume-dropdown__item--active {
  color: var(--lume-primary);
  font-weight: 600;
  background: color-mix(in srgb, var(--lume-primary) 10%, var(--lume-surface));
}
.lume-dropdown__item--active:hover:not(:disabled),
.lume-dropdown__item--active:focus-visible {
  background: color-mix(in srgb, var(--lume-primary) 14%, var(--lume-surface));
}
.lume-dropdown__item--danger {
  color: var(--lume-danger);
}
.lume-dropdown__item--danger.lume-dropdown__item--active {
  background: color-mix(in srgb, var(--lume-danger) 10%, var(--lume-surface));
}
.lume-dropdown__item:disabled,
.lume-dropdown__item[aria-disabled='true'] {
  opacity: 0.45;
  cursor: not-allowed;
}
.lume-dropdown__item :deep(.lume-ripple-wave) {
  opacity: 0.12;
}
.lume-dropdown__check {
  flex: none;
  width: 16px;
  text-align: center;
  color: var(--lume-primary);
  font-size: 12px;
  line-height: 1;
}
.lume-dropdown__item--danger .lume-dropdown__check {
  color: var(--lume-danger);
}
.lume-dropdown__body {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.lume-dropdown__label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lume-dropdown__desc {
  color: var(--lume-muted);
  font-size: var(--lume-font-sm);
  font-weight: 400;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lume-dropdown__shortcut {
  flex: none;
  color: var(--lume-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.lume-dropdown__divider {
  height: 1px;
  margin: 5px 4px;
  background: var(--lume-border);
}
.lume-dropdown__heading {
  padding: 8px 10px 4px;
  color: var(--lume-muted);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.78;
}
.lume-dropdown__empty {
  padding: 14px 12px;
  color: var(--lume-muted);
  font-size: var(--lume-font-sm);
  text-align: center;
}

.lume-dropdown-enter-active,
.lume-dropdown-leave-active {
  transition: opacity var(--lume-dur-fast) var(--lume-ease),
    transform var(--lume-dur-fast) var(--lume-ease);
}
.lume-dropdown-enter-from,
.lume-dropdown-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}
.lume-dropdown__menu--top.lume-dropdown-enter-from,
.lume-dropdown__menu--top.lume-dropdown-leave-to {
  transform: translateY(4px) scale(0.98);
}
</style>
