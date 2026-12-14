export interface DropdownItem {
  /** 唯一键（缺省时用 value / label） */
  key?: string | number
  label?: string
  /** 选中后写入 v-model 的值（缺省时用 key / label） */
  value?: string | number
  /** 第二行说明文字 */
  description?: string
  /** 右侧快捷提示，如 ⌘E */
  shortcut?: string
  disabled?: boolean
  danger?: boolean
  /** 兼容写法：type='divider' 与 divider:true 等价 */
  type?: 'item' | 'divider' | 'heading'
  divider?: boolean
  heading?: boolean
  /** 显式指定选中态；不传则由 v-model 自动比较 */
  active?: boolean
}

export type DropdownPlacement =
  | 'auto'
  | 'bottom-start'
  | 'bottom-end'
  | 'bottom'
  | 'top-start'
  | 'top-end'
  | 'top'

/** 全局活跃下拉实例：同时只允许打开一个菜单 */
export const activeDropdown: { close: (() => void) | null } = {
  close: null
}
