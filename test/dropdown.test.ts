import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import AppDropdown from '../src/components/AppDropdown.vue'
import type { DropdownItem } from '../src/dropdown'

const items: DropdownItem[] = [
  { key: 'edit', label: '编辑', shortcut: '⌘E' },
  { key: 'copy', label: '复制' },
  { divider: true },
  { key: 'archive', label: '归档', disabled: true },
  { key: 'delete', label: '删除', danger: true }
]

async function flush() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 30))
  await nextTick()
}

function mountDropdown(props: Record<string, unknown> = {}) {
  return mount(AppDropdown, {
    props: { items, haptic: false, ...props },
    attachTo: document.body
  })
}

function menu() {
  return document.querySelector('.lume-dropdown__menu') as HTMLElement | null
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('AppDropdown', () => {
  it('点击触发器打开，选择菜单项后更新 v-model 并关闭', async () => {
    const wrapper = mountDropdown()
    await wrapper.trigger('click')
    await flush()
    expect(wrapper.emitted('open')).toBeTruthy()
    const m = menu()
    expect(m).toBeTruthy()

    const buttons = Array.from(
      m!.querySelectorAll<HTMLButtonElement>('[data-lume-dropdown-item]')
    )
    buttons[0].click()
    await flush()
    expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ key: 'edit' })
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['edit'])
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    expect(menu()).toBeNull()
    wrapper.unmount()
  })

  it('禁用项不可选，disabled 时不能打开', async () => {
    const wrapper = mountDropdown({ disabled: true })
    await wrapper.trigger('click')
    await flush()
    expect(wrapper.emitted('open')).toBeUndefined()
    expect(menu()).toBeNull()

    await wrapper.setProps({ disabled: false })
    await wrapper.trigger('click')
    await flush()
    const disabledBtn = document.querySelector(
      '[data-lume-dropdown-item][disabled]'
    ) as HTMLButtonElement
    expect(disabledBtn).toBeTruthy()
    disabledBtn.click()
    await flush()
    expect(wrapper.emitted('select')).toBeUndefined()
    expect(menu()).toBeTruthy()
    wrapper.unmount()
  })

  it('closeOnSelect=false 选择后保持打开', async () => {
    const wrapper = mountDropdown({ closeOnSelect: false })
    await wrapper.trigger('click')
    await flush()
    const first = document.querySelector('[data-lume-dropdown-item]') as HTMLButtonElement
    first.click()
    await flush()
    expect(wrapper.emitted('select')).toBeTruthy()
    expect(menu()).toBeTruthy()
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([true])
    wrapper.unmount()
  })

  it('Esc、外部点击关闭；点击菜单内部不关闭', async () => {
    const wrapper = mountDropdown()
    await wrapper.trigger('click')
    await flush()
    const m = menu()!
    m.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }))
    await flush()
    expect(menu()).toBeTruthy()

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    )
    await flush()
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    expect(wrapper.emitted('close')).toBeTruthy()

    await wrapper.trigger('click')
    await flush()
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }))
    await flush()
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false])
    wrapper.unmount()
  })

  it('空数据展示空状态；键盘 ArrowDown 打开并聚焦第一个可用项', async () => {
    const empty = mountDropdown({ items: [] })
    await empty.trigger('click')
    await flush()
    expect(document.querySelector('.lume-dropdown__empty')?.textContent).toContain('暂无选项')
    empty.unmount()
    document.body.innerHTML = ''

    const wrapper = mountDropdown()
    await wrapper.trigger('keydown', { key: 'ArrowDown' })
    await flush()
    expect(wrapper.emitted('open')).toBeTruthy()
    const active = document.activeElement as HTMLElement
    expect(active?.classList.contains('lume-dropdown__item')).toBe(true)
    expect(active?.getAttribute('disabled')).toBeNull()
    wrapper.unmount()
  })

  it('长列表正常选择：全部渲染并限制最大高度内部滚动', async () => {
    const longItems = Array.from({ length: 40 }, (_, i) => ({
      key: 'opt-' + i,
      value: i,
      label: '选项 ' + (i + 1)
    }))
    const wrapper = mountDropdown({ items: longItems, maxHeight: 240 })
    await wrapper.trigger('click')
    await flush()
    expect(document.querySelectorAll('[data-lume-dropdown-item]').length).toBe(40)
    const m = menu()!
    const maxH = parseInt(m.style.maxHeight, 10)
    expect(maxH).toBeGreaterThan(0)
    expect(maxH).toBeLessThanOrEqual(240)
    wrapper.unmount()
  })

  it('auto 方向：靠底部自动向上翻转并水平避让', async () => {
    const heightSpy = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300)
    const widthSpy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
    try {
      const wrapper = mountDropdown()
      ;(wrapper.element as HTMLElement).getBoundingClientRect = () =>
        ({
          top: 700,
          bottom: 740,
          left: 900,
          right: 1000,
          width: 100,
          height: 40,
          x: 900,
          y: 700,
          toJSON() {
            return this
          }
        }) as DOMRect
      await wrapper.trigger('click')
      await flush()
      const m = menu()!
      expect(m.classList.contains('lume-dropdown__menu--top')).toBe(true)
      expect(parseInt(m.style.top, 10)).toBe(394)
      expect(parseInt(m.style.left, 10)).toBe(800)
      wrapper.unmount()
    } finally {
      heightSpy.mockRestore()
      widthSpy.mockRestore()
    }
  })

  it('自定义 #menu 插槽可用，外部 class 会落到根节点', async () => {
    const wrapper = mount(AppDropdown, {
      props: { haptic: false },
      attrs: { class: 'my-dropdown' },
      slots: {
        trigger: '<template #trigger="{ open }"><button class="t">{{ open ? "开" : "关" }}</button></template>',
        menu: '<div class="custom-menu"><button class="custom-close">x</button></div>'
      },
      attachTo: document.body
    })
    expect(wrapper.classes()).toContain('my-dropdown')
    await wrapper.trigger('click')
    await flush()
    expect(document.querySelector('.custom-menu')).toBeTruthy()
    wrapper.unmount()
  })
})
