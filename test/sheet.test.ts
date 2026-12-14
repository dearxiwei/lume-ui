import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AppSheet from '../src/components/AppSheet.vue'
import AppDrawer from '../src/components/AppDrawer.vue'
import AppActionSheet from '../src/components/AppActionSheet.vue'

class FakeVisualViewport extends EventTarget {
  width = 390
  height = 844
  offsetTop = 0
  offsetLeft = 0
  scale = 1

  resize(height: number, offsetTop = 0) {
    this.height = height
    this.offsetTop = offsetTop
    this.dispatchEvent(new Event('resize'))
  }
}

let fakeVV: FakeVisualViewport

function wait(ms = 40) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function rect(top: number, bottom: number, height: number) {
  return {
    top,
    bottom,
    left: 0,
    right: 300,
    width: 300,
    height,
    x: 0,
    y: top,
    toJSON() {
      return this
    }
  } as DOMRect
}

beforeEach(() => {
  fakeVV = new FakeVisualViewport()
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: fakeVV })
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 })
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('底部弹层 / 抽屉的视口与滚动处理', () => {
  it('AppSheet 跟随 visualViewport，面板内部可滚动', async () => {
    const wrapper = mount(AppSheet, {
      props: { show: true, position: 'bottom' },
      slots: { default: '<div class="long"><input class="field" /></div>' },
      attachTo: document.body
    })
    await nextTick()
    await wait()

    const overlay = document.querySelector('.lume-overlay') as HTMLElement
    expect(overlay.style.height).toBe('844px')
    expect(overlay.style.top).toBe('0px')

    const panel = document.querySelector('.lume-panel') as HTMLElement
    expect(panel.style.maxHeight).toContain('calc(100%')
    expect(panel.querySelector('.lume-panel__body .field')).toBeTruthy()

    // 输入法弹出：可见区域变矮并上移，overlay 跟随，不再顶出屏幕或沉到键盘下
    fakeVV.resize(500, 120)
    await wait(60)
    expect(overlay.style.height).toBe('500px')
    expect(overlay.style.top).toBe('120px')
    wrapper.unmount()
  })

  it('AppSheet 聚焦输入框时把输入框滚进内部滚动区域', async () => {
    const wrapper = mount(AppSheet, {
      props: { show: true, position: 'bottom' },
      slots: { default: '<div><input class="field" /></div>' },
      attachTo: document.body
    })
    await nextTick()
    await wait()

    const body = document.querySelector('.lume-panel__body') as HTMLElement
    const input = document.querySelector('.field') as HTMLElement
    let scrollTop = 0
    Object.defineProperty(body, 'scrollTop', {
      configurable: true,
      get: () => scrollTop,
      set: (v: number) => {
        scrollTop = v
      }
    })
    body.getBoundingClientRect = () => rect(100, 400, 300)
    input.getBoundingClientRect = () => rect(380, 420, 40)

    input.focus()
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await wait(40)
    expect(scrollTop).toBe(32)

    // 输入框跑到上方不可见区时反向滚动
    input.getBoundingClientRect = () => rect(20, 60, 40)
    input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await wait(40)
    expect(scrollTop).toBe(0)
    wrapper.unmount()
  })

  it('keyboardAvoid=false 时不跟随 visualViewport', async () => {
    const wrapper = mount(AppSheet, {
      props: { show: true, position: 'bottom', keyboardAvoid: false },
      slots: { default: '<div>content</div>' },
      attachTo: document.body
    })
    await nextTick()
    await wait()
    const overlay = document.querySelector('.lume-overlay') as HTMLElement
    expect(overlay.style.height).toBe('')
    expect(overlay.style.top).toBe('')
    wrapper.unmount()
  })

  it('AppDrawer 底部模式内部滚动并限制在可见区域内', async () => {
    const wrapper = mount(AppDrawer, {
      props: { show: true, position: 'bottom', size: '70vh' },
      slots: { default: '<div><input class="drawer-field" /></div>' },
      attachTo: document.body
    })
    await nextTick()
    await wait()
    const overlay = document.querySelector('.lume-overlay') as HTMLElement
    const drawer = document.querySelector('.lume-drawer') as HTMLElement
    expect(overlay.style.height).toBe('844px')
    expect(drawer.style.maxHeight).toContain('min(70vh')
    expect(drawer.querySelector('.lume-drawer__body .drawer-field')).toBeTruthy()

    fakeVV.resize(420, 200)
    await wait(60)
    expect(overlay.style.height).toBe('420px')
    expect(overlay.style.top).toBe('200px')
    wrapper.unmount()
  })

  it('AppActionSheet 长列表可滚动并支持 maxHeight 参数', async () => {
    const wrapper = mount(AppActionSheet, {
      props: {
        show: true,
        maxHeight: 200,
        actions: Array.from({ length: 12 }, (_, i) => ({ label: '操作 ' + i }))
      },
      attachTo: document.body
    })
    await nextTick()
    await wait()
    const panel = document.querySelector('.lume-panel') as HTMLElement
    expect(panel.style.maxHeight).toContain('min(200px, calc(100%')
    const body = panel.querySelector('.lume-panel__body') as HTMLElement
    expect(body.querySelectorAll('.lume-action').length).toBe(13)
    wrapper.unmount()
  })
})
