import { getCurrentScope, onScopeDispose } from 'vue'

/**
 * 一维拖动（核心方法）
 * ------------------------------------------------------------------
 * 只跟踪一个轴（x 或 y）上的指针拖动，内置：
 *  - 起拖阈值（activationDistance）：避免点按被误判为拖动
 *  - 方向锁定（directionRatio）：主轴位移必须明显大于副轴，否则放弃本次拖动，
 *    把纵向滚动等手势留给页面
 *  - min/max 钳制由调用方在 onMove 里处理（不同组件语义不同，比如侧栏用 progress 0~1）
 *
 * 用法（不依赖组件）：
 *   const drag = createDrag1D({
 *     axis: 'x',
 *     onMove: (delta) => { ... },
 *     onEnd: (delta, ev, canceled) => { ... }
 *   })
 *   el.addEventListener('pointerdown', (e) => drag.start(e))
 *   // 组件卸载时 drag.destroy()
 */

export type DragAxis = 'x' | 'y'

export interface Drag1DOptions {
  /** 拖动轴，默认 x */
  axis?: DragAxis
  /** 起拖前需要移动的最小距离（px），默认 8 */
  activationDistance?: number
  /** 方向锁定比率：主轴位移 >= 副轴位移 * ratio 才认定为该轴拖动，默认 1.2 */
  directionRatio?: number
  /** 只接受指定方向的拖动：1=正向（右/下），-1=反向（左/上）；默认两个方向都接受 */
  direction?: 1 | -1
  /** 拖动中是否阻止浏览器默认行为（滚动/选中），默认 true */
  preventDefault?: boolean
  onStart?: (ev: PointerEvent, delta: number) => void
  /** delta 为相对起点的主轴位移（px），向右/向下为正 */
  onMove?: (delta: number, ev: PointerEvent) => void
  /** 仅在真正进入拖动后触发；canceled=true 表示被系统打断（pointercancel / cancel()） */
  onEnd?: (delta: number, ev: PointerEvent, canceled: boolean) => void
}

export interface Drag1D {
  /** 当前是否处于拖动中（已越过起拖阈值） */
  readonly dragging: boolean
  /** 从 pointerdown 事件开始跟踪一次拖动 */
  start: (ev: PointerEvent) => void
  /** 手动取消当前拖动（会以 canceled=true 触发 onEnd） */
  cancel: () => void
  /** 移除全局监听，释放一切状态 */
  destroy: () => void
}

interface DragState {
  pointerId: number
  startMain: number
  startCross: number
  active: boolean
  delta: number
  lastEvent: PointerEvent | null
}

export function createDrag1D(options: Drag1DOptions = {}): Drag1D {
  const axis: DragAxis = options.axis ?? 'x'
  const activation = Math.max(0, options.activationDistance ?? 8)
  const directionRatio = Math.max(0, options.directionRatio ?? 1.2)
  const direction = options.direction
  const shouldPrevent = options.preventDefault !== false

  let state: DragState | null = null

  const coord = (ev: PointerEvent) => (axis === 'x' ? ev.clientX : ev.clientY)
  const crossCoord = (ev: PointerEvent) => (axis === 'x' ? ev.clientY : ev.clientX)

  function removeListeners() {
    if (typeof window === 'undefined') return
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
  }

  function cleanup() {
    removeListeners()
    state = null
  }

  function onPointerMove(ev: PointerEvent) {
    const st = state
    if (!st || ev.pointerId !== st.pointerId) return
    st.lastEvent = ev
    const main = coord(ev) - st.startMain
    const cross = crossCoord(ev) - st.startCross

    if (!st.active) {
      const absMain = Math.abs(main)
      const absCross = Math.abs(cross)
      if (absMain >= activation) {
        if (direction && Math.sign(main) !== direction) {
          // 反方向拖动：本次手势不归这个控制器，直接放弃
          cleanup()
          return
        }
        if (absMain >= absCross * directionRatio) {
          st.active = true
          st.delta = main
          options.onStart?.(ev, main)
          if (shouldPrevent && ev.cancelable) ev.preventDefault()
          options.onMove?.(main, ev)
          return
        }
        if (absCross >= activation) {
          // 方向不符（例如在可纵向滚动的区域里上下滑）：放弃本次拖动
          cleanup()
          return
        }
        return
      }
      if (absCross >= activation) {
        cleanup()
      }
      return
    }

    st.delta = main
    if (shouldPrevent && ev.cancelable) ev.preventDefault()
    options.onMove?.(main, ev)
  }

  function onPointerUp(ev: PointerEvent) {
    const st = state
    if (!st || ev.pointerId !== st.pointerId) return
    const wasActive = st.active
    const delta = wasActive ? coord(ev) - st.startMain : 0
    cleanup()
    if (wasActive) options.onEnd?.(delta, ev, false)
  }

  function onPointerCancel(ev: PointerEvent) {
    const st = state
    if (!st || ev.pointerId !== st.pointerId) return
    const wasActive = st.active
    const delta = st.delta
    const last = ev
    cleanup()
    if (wasActive) options.onEnd?.(delta, last, true)
  }

  return {
    get dragging() {
      return !!state?.active
    },
    start(ev: PointerEvent) {
      if (state) return
      if (ev.pointerType === 'mouse' && ev.button !== 0) return
      if (ev.isPrimary === false) return
      state = {
        pointerId: ev.pointerId,
        startMain: coord(ev),
        startCross: crossCoord(ev),
        active: false,
        delta: 0,
        lastEvent: ev
      }
      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
      window.addEventListener('pointercancel', onPointerCancel)
    },
    cancel() {
      const st = state
      if (!st) return
      const wasActive = st.active
      const delta = st.delta
      const last = st.lastEvent
      cleanup()
      if (wasActive && last) options.onEnd?.(delta, last, true)
    },
    destroy() {
      cleanup()
    }
  }
}

/** 组合式 API 版本：在当前组件作用域内自动 destroy() */
export function useDrag1D(options: Drag1DOptions = {}): Drag1D {
  const drag = createDrag1D(options)
  if (getCurrentScope()) {
    onScopeDispose(() => drag.destroy())
  }
  return drag
}
