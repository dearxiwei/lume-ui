import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AppSidebar from '../src/components/AppSidebar.vue'

interface FakeTouch {
  identifier: number
  clientX: number
  clientY: number
  pageX: number
  pageY: number
}

function touch(id: number, x: number, y: number): FakeTouch {
  return { identifier: id, clientX: x, clientY: y, pageX: x, pageY: y }
}

function fireTouch(
  target: EventTarget,
  type: string,
  touches: FakeTouch[],
  changedTouches?: FakeTouch[]
) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(ev, 'touches', { value: touches })
  Object.defineProperty(ev, 'changedTouches', { value: changedTouches ?? touches })
  target.dispatchEvent(ev)
}

function swipe(
  target: EventTarget,
  id: number,
  fromX: number,
  toX: number,
  fromY = 220
) {
  fireTouch(target, 'touchstart', [touch(id, fromX, fromY)])
  const mid = (fromX + toX) / 2
  fireTouch(target, 'touchmove', [touch(id, mid, fromY)])
  fireTouch(target, 'touchmove', [touch(id, toX, fromY)])
  fireTouch(target, 'touchend', [], [touch(id, toX, fromY)])
}

function firePointer(type: string, x: number, y: number, id = 1) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(ev, {
    pointerId: { value: id },
    pointerType: { value: 'mouse' },
    isPrimary: { value: true },
    button: { value: 0 },
    clientX: { value: x },
    clientY: { value: y }
  })
  return ev
}

function dragPointer(fromX: number, toX: number, y = 220) {
  document.body.dispatchEvent(firePointer('pointerdown', fromX, y))
  window.dispatchEvent(firePointer('pointermove', (fromX + toX) / 2, y))
  window.dispatchEvent(firePointer('pointermove', toX, y))
  window.dispatchEvent(firePointer('pointerup', toX, y))
}

function lastShow(wrapper: ReturnType<typeof mount>): boolean | undefined {
  const events = wrapper.emitted('update:show')
  if (!events || !events.length) return undefined
  return events[events.length - 1][0] as boolean
}

async function mountSidebar(position: 'left' | 'right') {
  const wrapper = mount(AppSidebar, {
    props: { show: false, position, haptic: false },
    attachTo: document.body,
    slots: { default: '<div data-testid="sidebar-inner">content</div>' }
  })
  await nextTick()
  return wrapper
}

async function settleAnimation() {
  await new Promise((resolve) => setTimeout(resolve, 80))
  await nextTick()
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('AppSidebar 全局外部滑动', () => {
  it('左侧：外部向右滑打开，遮罩上向左滑关闭', async () => {
    const wrapper = await mountSidebar('left')
    swipe(document.body, 11, 20, 320)
    await nextTick()
    expect(lastShow(wrapper)).toBe(true)

    await wrapper.setProps({ show: true })
    await settleAnimation()
    const overlay = document.querySelector('.lume-sidebar__overlay')
    expect(overlay).toBeTruthy()

    swipe(overlay!, 12, 820, 420)
    await nextTick()
    expect(lastShow(wrapper)).toBe(false)
    wrapper.unmount()
  })

  it('右侧：外部向左滑打开，遮罩上向右滑关闭', async () => {
    const wrapper = await mountSidebar('right')
    swipe(document.body, 21, 1000, 700)
    await nextTick()
    expect(lastShow(wrapper)).toBe(true)

    await wrapper.setProps({ show: true })
    await settleAnimation()
    const overlay = document.querySelector('.lume-sidebar__overlay')
    expect(overlay).toBeTruthy()

    swipe(overlay!, 22, 200, 600)
    await nextTick()
    expect(lastShow(wrapper)).toBe(false)
    wrapper.unmount()
  })

  it('左侧：反向滑动不会打开', async () => {
    const wrapper = await mountSidebar('left')
    swipe(document.body, 31, 320, 20)
    await nextTick()
    expect(lastShow(wrapper)).toBeUndefined()
    wrapper.unmount()
  })

  it('左侧：鼠标外部拖动打开 / 关闭，且默认不显示边缘小竖杠', async () => {
    const wrapper = await mountSidebar('left')
    expect(document.querySelector('.lume-sidebar-edge')).toBeNull()
    dragPointer(20, 320)
    await nextTick()
    expect(lastShow(wrapper)).toBe(true)

    await wrapper.setProps({ show: true, overlay: false })
    await settleAnimation()
    dragPointer(800, 400)
    await nextTick()
    expect(lastShow(wrapper)).toBe(false)
    wrapper.unmount()
  })

  it('侧边栏拖动过程中模糊强度随打开比例变化', async () => {
    const wrapper = await mountSidebar('left')
    fireTouch(document.body, 'touchstart', [touch(41, 20, 220)])
    fireTouch(document.body, 'touchmove', [touch(41, 180, 220)])
    await nextTick()
    const panel = document.querySelector('.lume-sidebar') as HTMLElement
    const readBlur = () => {
      const v =
        panel.style.backdropFilter ||
        panel.style.getPropertyValue('backdrop-filter') ||
        panel.style.getPropertyValue('-webkit-backdrop-filter')
      const m = /blur\(([0-9.]+)px\)/.exec(v)
      return m ? parseFloat(m[1]) : -1
    }
    const first = readBlur()
    expect(first).toBeGreaterThan(0)

    fireTouch(document.body, 'touchmove', [touch(41, 360, 220)])
    await nextTick()
    const second = readBlur()
    expect(second).toBeGreaterThan(first)

    fireTouch(document.body, 'touchend', [], [touch(41, 360, 220)])
    await nextTick()
    wrapper.unmount()
  })

  it('右侧：鼠标外部拖动打开 / 关闭', async () => {
    const wrapper = await mountSidebar('right')
    dragPointer(1000, 700)
    await nextTick()
    expect(lastShow(wrapper)).toBe(true)

    await wrapper.setProps({ show: true, overlay: false })
    await settleAnimation()
    dragPointer(200, 600)
    await nextTick()
    expect(lastShow(wrapper)).toBe(false)
    wrapper.unmount()
  })
})
