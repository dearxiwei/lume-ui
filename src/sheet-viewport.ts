import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

export interface VisualViewportMetrics {
  top: number
  left: number
  width: number
  height: number
  scale: number
  keyboardInset: number
  keyboardOpen: boolean
}

/**
 * 读取 visualViewport（输入法弹出时可见区域会变矮 / 上移）。
 * 不支持 visualViewport 的环境回退到 window.innerWidth/innerHeight。
 */
export function useVisualViewport() {
  const state = ref<VisualViewportMetrics>({
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    scale: 1,
    keyboardInset: 0,
    keyboardOpen: false
  })

  let raf = 0
  let mounted = false

  function measure() {
    if (!mounted || typeof window === 'undefined') return
    const vv = window.visualViewport
    const baseWidth = window.innerWidth || 0
    const baseHeight = window.innerHeight || 0
    if (vv) {
      const top = vv.offsetTop || 0
      const left = vv.offsetLeft || 0
      const width = vv.width || baseWidth
      const height = vv.height || baseHeight
      const keyboardInset = Math.max(0, baseHeight - height - top)
      state.value = {
        top,
        left,
        width,
        height,
        scale: vv.scale || 1,
        keyboardInset,
        keyboardOpen: keyboardInset > 80 || height < baseHeight * 0.75
      }
    } else {
      state.value = {
        top: 0,
        left: 0,
        width: baseWidth,
        height: baseHeight,
        scale: 1,
        keyboardInset: 0,
        keyboardOpen: false
      }
    }
  }

  function scheduleMeasure() {
    if (typeof requestAnimationFrame !== 'function') {
      measure()
      return
    }
    if (raf) cancelAnimationFrame(raf)
    raf = requestAnimationFrame(() => {
      raf = 0
      measure()
    })
  }

  const onWindowResize = () => scheduleMeasure()

  onMounted(() => {
    mounted = true
    measure()
    if (typeof window === 'undefined') return
    window.addEventListener('resize', onWindowResize)
    const vv = window.visualViewport
    vv?.addEventListener('resize', scheduleMeasure)
    vv?.addEventListener('scroll', scheduleMeasure)
  })

  onBeforeUnmount(() => {
    mounted = false
    if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
    if (typeof window === 'undefined') return
    window.removeEventListener('resize', onWindowResize)
    const vv = window.visualViewport
    vv?.removeEventListener('resize', scheduleMeasure)
    vv?.removeEventListener('scroll', scheduleMeasure)
  })

  return state
}

/**
 * 底部弹层 / 抽屉的视口适配：
 *  - overlay 跟随 visualViewport 的可见区域（键盘弹出时自动收在键盘上方）
 *  - 聚焦输入框后把它滚进内部滚动区域，避免被键盘或面板边缘挡住
 */
export function useSheetViewport(
  bodyRef: Ref<HTMLElement | null>,
  enabled: () => boolean
) {
  const viewport = useVisualViewport()
  let timers: number[] = []
  let rafId = 0

  const viewportStyle = computed<Record<string, string>>(() => {
    const out: Record<string, string> = {}
    if (!enabled()) return out
    const v = viewport.value
    if (!v.width || !v.height) return out
    out.top = `${Math.round(v.top)}px`
    out.left = `${Math.round(v.left)}px`
    out.width = `${Math.round(v.width)}px`
    out.height = `${Math.round(v.height)}px`
    out.right = 'auto'
    out.bottom = 'auto'
    return out
  })

  function clearTimers() {
    if (rafId) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId)
      rafId = 0
    }
    if (timers.length) {
      timers.forEach((t) => clearTimeout(t))
      timers = []
    }
  }

  function hasFocusedField() {
    if (typeof document === 'undefined') return false
    const body = bodyRef.value
    const active = document.activeElement as HTMLElement | null
    return !!body && !!active && body.contains(active)
  }

  function ensureFocusedVisible() {
    if (!enabled() || !hasFocusedField()) return
    const body = bodyRef.value
    const active = document.activeElement as HTMLElement | null
    if (!body || !active) return
    const bodyRect = body.getBoundingClientRect()
    // 无布局环境（如测试或隐藏状态）不做滚动计算
    if (bodyRect.height <= 0) return
    const elRect = active.getBoundingClientRect()
    const pad = 12
    const bottomLimit = bodyRect.bottom - pad
    const topLimit = bodyRect.top + pad
    if (elRect.bottom > bottomLimit) {
      body.scrollTop = Math.max(0, body.scrollTop + (elRect.bottom - bottomLimit))
    } else if (elRect.top < topLimit) {
      body.scrollTop = Math.max(0, body.scrollTop - (topLimit - elRect.top))
    }
  }

  function scheduleEnsureFocusedVisible() {
    if (!enabled() || !hasFocusedField()) return
    clearTimers()
    const run = () => {
      rafId = 0
      ensureFocusedVisible()
    }
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(run)
    } else {
      run()
    }
    // 输入法弹出 / 收起动画有延迟，补几次校正
    ;[60, 180, 320].forEach((ms) => {
      timers.push(window.setTimeout(run, ms))
    })
  }

  function onFocusIn(ev: FocusEvent) {
    const target = ev.target as HTMLElement | null
    if (!target) return
    const isField =
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    if (!isField) return
    scheduleEnsureFocusedVisible()
  }

  watch(viewport, () => {
    scheduleEnsureFocusedVisible()
  })

  onBeforeUnmount(clearTimers)

  return { viewport, viewportStyle, onFocusIn, ensureFocusedVisible, scheduleEnsureFocusedVisible }
}
