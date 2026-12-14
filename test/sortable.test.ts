import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AppSortable from '../src/components/AppSortable.vue'

describe('AppSortable', () => {
  it('外部传入的 class 会落到列表根节点（间距等样式才能生效）', () => {
    const wrapper = mount(AppSortable, {
      props: { modelValue: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] },
      attrs: { class: 'side-panel-sort' },
      slots: { default: '<span>{{ params.item.name }}</span>' }
    })
    expect(wrapper.classes()).toContain('lume-sortable')
    expect(wrapper.classes()).toContain('side-panel-sort')
    expect(wrapper.findAll('.lume-sortable__item').length).toBe(2)
    wrapper.unmount()
  })
})
