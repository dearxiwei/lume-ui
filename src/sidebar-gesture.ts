/**
 * 多个 AppSidebar 实例（例如左右各一个）同时存在时的外部手势互斥。
 * 同一个触摸/拖动只允许一个侧边栏响应，避免左右两侧同时跟手。
 */
export const sidebarExternalGesture: { owner: object | null } = {
  owner: null
}
