<script setup lang="ts">
import { ref } from 'vue'
import {
  AppActionSheet,
  AppAvatar,
  AppBackTop,
  AppBadge,
  AppButton,
  AppCard,
  AppCheckbox,
  AppDialog,
  AppDivider,
  AppDropdown,
  AppDrawer,
  AppInput,
  AppListItem,
  AppPagination,
  AppPopover,
  AppProgress,
  AppRadioGroup,
  AppRate,
  AppResult,
  AppSegmented,
  AppSheet,
  AppSidebar,
  AppSortable,
  AppSpinner,
  AppSteps,
  AppSwitch,
  AppTabs,
  AppTag,
  AppTimeline,
  AppTooltip,
  canVibrate,
  haptic,
  toast,
  useLume,
  type DropdownItem
} from '../index'

const ui = useLume()
const name = ref('')
const on = ref(true)
const remember = ref(true)
const plan = ref<string | number>('pro')
const view = ref<string | number>('a')
const tab = ref<string | number>('x')
const showSheet = ref(false)
const showDialog = ref(false)
const rate = ref(4)
const page = ref(2)
const showActions = ref(false)
const showSidebar = ref(false)
const showDrawer = ref(false)
const sidebarPosition = ref<string | number>('left')
const sidebarDragOpen = ref(true)
const sidebarDragClose = ref(true)
const sidebarThresholdPct = ref(10)
const sidebarRatioPct = ref(66)
const sidebarShortcut = ref('/')
const sheetHandle = ref(true)
const drawerFields = ref(['', '', '', '', '', ''])
const dropdownValue = ref<string | number | null>('edit')
const dropdownCloseOnSelect = ref(true)
const dropdownDisabled = ref(false)
const dropdownItems: DropdownItem[] = [
  { heading: true, label: '常用操作' },
  { key: 'edit', label: '编辑', shortcut: '⌘E' },
  { key: 'copy', label: '复制链接', shortcut: '⌘C' },
  { key: 'share', label: '分享…', description: '发送给朋友或团队' },
  { divider: true },
  { key: 'archive', label: '归档（无权限）', disabled: true },
  { key: 'delete', label: '删除', danger: true, shortcut: '⌫' }
]
function onDropdownSelect(item: DropdownItem) {
  toast('下拉菜单选择：' + (item.label || ''), { type: item.danger ? 'warning' : 'info' })
}
const cityValue = ref<string | number | null>('杭州')
const cityItems: DropdownItem[] = [
  '北京',
  '上海',
  '广州',
  '深圳',
  '杭州',
  '成都',
  '重庆',
  '武汉',
  '西安',
  '南京',
  '苏州',
  '天津',
  '长沙',
  '郑州',
  '青岛',
  '沈阳',
  '大连',
  '厦门',
  '福州',
  '合肥',
  '昆明',
  '南宁',
  '贵阳',
  '海口',
  '太原',
  '石家庄',
  '哈尔滨',
  '长春',
  '南昌',
  '济南',
  '宁波',
  '无锡'
].map((name, i) => ({ key: 'city-' + i, value: name, label: name }))
function onCitySelect(item: DropdownItem) {
  toast('已选择城市：' + (item.label || ''), { type: 'info' })
}
const folders = ref([
  { id: 'work', name: '工作区', count: 45, color: '#5e72e4' },
  { id: 'life', name: '生活', count: 18, color: '#5f7f6a' },
  { id: 'study', name: '学习', count: 32, color: '#c9a06a' },
  { id: 'fav', name: '收藏夹', count: 23, color: '#c24b4b' }
])
const presets = ['#5e72e4', '#7e9cc9', '#5f7f6a', '#c9a06a', '#c24b4b', '#9a8aa6']
function onAction(a: { label: string }) {
  toast('选择了：' + a.label, { type: 'info' })
}
</script>

<template>
  <main class="lume-col" style="padding: var(--lume-pad)">
    <AppCard title="主题 / 明暗管理" subtitle="统一主题色 + 明暗，自动计算前景色防看不清">
      <div class="lume-col">
        <AppSegmented
          :model-value="ui.config.theme"
          :options="[
            { label: '亮色', value: 'light' },
            { label: '暗色', value: 'dark' },
            { label: '跟随系统', value: 'auto' }
          ]"
          @update:model-value="ui.set({ theme: $event as 'light' | 'dark' | 'auto' })"
        />
        <div class="lume-row lume-between">
          <span>主题色</span>
          <div class="lume-row lume-wrap">
            <button
              v-for="c in presets"
              :key="c"
              class="swatch"
              :style="{ background: c }"
              :aria-label="c"
              @click="ui.set({ primary: c })"
            />
          </div>
        </div>
        <div class="lume-row lume-wrap">
          <AppButton variant="primary">主色按钮</AppButton>
          <AppButton variant="danger">危险按钮</AppButton>
          <AppTag variant="primary">主色标签</AppTag>
          <AppTag variant="warning">警告标签</AppTag>
          <AppTag variant="success">成功标签</AppTag>
        </div>
      </div>
    </AppCard>

    <AppCard title="质感与偏好" subtitle="全局默认 / 运行时覆盖">
      <div class="lume-col">
        <div class="lume-row lume-between">
          <span>毛玻璃</span>
          <AppSwitch :model-value="ui.config.glass" @update:model-value="ui.set({ glass: $event })" />
        </div>
        <div class="lume-row lume-between">
          <span>曲线动效</span>
          <AppSwitch
            :model-value="ui.config.motion !== 'none'"
            @update:model-value="ui.set({ motion: $event ? 'spring' : 'none' })"
          />
        </div>
        <div class="lume-row lume-between">
          <span>震动（安卓）</span>
          <span class="lume-muted" style="font-size: var(--lume-font-sm)">
            {{ canVibrate() ? '可用' : '当前不可用' }}
          </span>
        </div>
      </div>
    </AppCard>

    <AppCard
      title="全局侧边栏 · AppSidebar"
      subtitle="全局外部横滑开合 · 面板拖动 · 快捷键 / · 模糊随开合比例变化"
    >
      <div class="lume-col">
        <div class="lume-row lume-wrap">
          <AppButton variant="primary" @click="showSidebar = true">打开侧边栏</AppButton>
          <AppButton @click="showDrawer = true">打开底部抽屉（可向下拖关闭）</AppButton>
        </div>
        <div class="lume-row lume-between">
          <span>停靠位置</span>
          <AppSegmented
            v-model="sidebarPosition"
            :options="[
              { label: '左侧', value: 'left' },
              { label: '右侧', value: 'right' }
            ]"
          />
        </div>
        <div class="lume-row lume-between">
          <span>允许拖动打开</span>
          <AppSwitch v-model="sidebarDragOpen" />
        </div>
        <div class="lume-row lume-between">
          <span>允许拖动关闭</span>
          <AppSwitch v-model="sidebarDragClose" />
        </div>
        <div class="lume-col" style="gap: 4px">
          <span class="lume-muted" style="font-size: var(--lume-font-sm)">
            拉开后占比：屏幕宽度的 {{ sidebarRatioPct }}%
          </span>
          <AppSlider
            v-model="sidebarRatioPct"
            :min="40"
            :max="96"
            :step="1"
            :show-value="false"
          />
        </div>
        <div class="lume-col" style="gap: 4px">
          <span class="lume-muted" style="font-size: var(--lume-font-sm)">
            拖动阈值：侧栏宽度的 {{ sidebarThresholdPct }}%
          </span>
          <AppSlider
            v-model="sidebarThresholdPct"
            :min="4"
            :max="50"
            :step="1"
            :show-value="false"
          />
        </div>
        <AppInput v-model="sidebarShortcut" label="全局开合快捷键" placeholder="默认 /" />
        <div class="lume-row lume-between">
          <span>底部抽屉小横杠</span>
          <AppSwitch v-model="sheetHandle" />
        </div>
      </div>
    </AppCard>

    <AppCard
      title="下拉菜单 · AppDropdown"
      subtitle="仅点击触发 · 自动选择弹出方向与视口边界避让 · 毛玻璃 · 键盘操作"
    >
      <div class="lume-col">
        <div class="lume-row lume-wrap">
          <AppDropdown
            v-model="dropdownValue"
            :items="dropdownItems"
            :close-on-select="dropdownCloseOnSelect"
            :disabled="dropdownDisabled"
            @select="onDropdownSelect"
          >
            <template #trigger="{ open }">
              <AppButton variant="primary">更多操作 {{ open ? '▴' : '▾' }}</AppButton>
            </template>
          </AppDropdown>
          <span class="lume-muted" style="font-size: var(--lume-font-sm)">
            当前值：{{ dropdownValue ?? '未选择' }}
          </span>
        </div>
        <div class="lume-row lume-between">
          <span>选中后关闭</span>
          <AppSwitch v-model="dropdownCloseOnSelect" />
        </div>
        <div class="lume-row lume-between">
          <span>禁用</span>
          <AppSwitch v-model="dropdownDisabled" />
        </div>
        <p class="lume-muted" style="margin: 0; font-size: var(--lume-font-sm)">
          支持分组标题、禁用项、分割线、危险项、空状态与自定义菜单/条目插槽；靠近边缘会自动翻转并限制高度滚动。
        </p>
      </div>
    </AppCard>

    <AppCard
      title="下拉菜单 · 长列表选择"
      subtitle="32 个选项 · 选中打勾 · 超出高度内部滚动 · 菜单宽度跟随触发器"
    >
      <div class="lume-col">
        <div class="lume-col" style="gap: 6px">
          <span class="lume-muted" style="font-size: var(--lume-font-sm)">常用城市</span>
          <AppDropdown
            v-model="cityValue"
            :items="cityItems"
            :max-height="260"
            block
            @select="onCitySelect"
          >
            <template #trigger="{ open }">
              <AppButton block class="select-trigger-btn">
                <span class="select-trigger-label">{{ cityValue ?? '请选择城市' }}</span>
                <span class="select-trigger-arrow">{{ open ? '▴' : '▾' }}</span>
              </AppButton>
            </template>
          </AppDropdown>
        </div>
        <div class="lume-muted" style="font-size: var(--lume-font-sm)">
          已选：{{ cityValue ?? '暂无' }}
        </div>
      </div>
    </AppCard>

    <AppCard title="分段 / 标签页">
      <div class="lume-col">
        <AppSegmented
          v-model="view"
          :options="[
            { label: '全部', value: 'a' },
            { label: '进行中', value: 'b' },
            { label: '已完成', value: 'c' }
          ]"
        />
        <AppTabs
          v-model="tab"
          :tabs="[
            { key: 'x', label: '概览' },
            { key: 'y', label: '配置' },
            { key: 'z', label: '日志' }
          ]"
        />
      </div>
    </AppCard>

    <div class="lume-split">
      <AppCard title="表单">
        <div class="lume-col">
          <AppInput v-model="name" label="名称" placeholder="输入点东西" />
          <AppCheckbox v-model="remember" label="记住我" />
          <AppRadioGroup
            v-model="plan"
            :options="[
              { label: '基础版', value: 'free' },
              { label: '专业版', value: 'pro' }
            ]"
          />
          <AppProgress :value="65" />
          <div class="lume-row">
            <AppButton variant="primary" @click="showDialog = true">主按钮</AppButton>
            <AppButton variant="danger">危险</AppButton>
            <AppButton variant="ghost" @click="toast('幽灵按钮', { type: 'info' })">幽灵</AppButton>
          </div>
        </div>
      </AppCard>

      <AppCard title="列表 / 展示">
        <div class="lume-list" style="margin: calc(var(--lume-pad) * -1)">
          <AppListItem title="项目 A" subtitle="副标题" clickable @click="showSheet = true">
            <template #leading><AppAvatar name="LA" :size="32" /></template>
            <template #trailing><AppSwitch v-model="on" /></template>
          </AppListItem>
          <AppListItem title="项目 B" clickable>
            <template #trailing><AppBadge count="5"><AppAvatar name="B" :size="28" /></AppBadge></template>
          </AppListItem>
          <AppListItem title="项目 C" clickable>
            <template #trailing>
              <AppTag variant="success">正常</AppTag>
              <AppSpinner :size="16" />
            </template>
          </AppListItem>
        </div>
      </AppCard>
    </div>

    <AppButton block variant="primary" @click="showSheet = true">
      打开底部弹层（顶部小横杠可向下拖关闭，桌面自动居中）
    </AppButton>

    <AppCard title="更多组件">
      <div class="lume-col">
        <AppSteps
          :active="1"
          :steps="[
            { title: '已下单', description: '10:00' },
            { title: '已支付', description: '10:02' },
            { title: '已发货' }
          ]"
        />
        <AppDivider />
        <div class="lume-row lume-between">
          <span>评分</span>
          <AppRate v-model="rate" />
        </div>
        <div class="lume-row lume-between">
          <span>气泡 / 提示</span>
          <div class="lume-row">
            <AppPopover>
              <template #trigger><AppButton size="sm">Popover</AppButton></template>
              这是气泡内容
            </AppPopover>
            <AppTooltip text="这是一个提示">
              <AppButton size="sm" variant="ghost">Tooltip</AppButton>
            </AppTooltip>
          </div>
        </div>
        <AppDivider />
        <AppTimeline
          :items="[
            { title: '创建任务', time: '09:00', type: 'success' },
            { title: '执行中', content: '处理第 2/5 步', time: '09:03', type: 'info' },
            { title: '等待资源', time: '09:05', type: 'warning' }
          ]"
        />
        <AppDivider />
        <AppPagination v-model="page" :total="120" :page-size="10" />
        <AppDivider />
        <AppResult status="success" title="操作成功" description="数据已保存" />
        <AppButton block @click="showActions = true">打开动作面板</AppButton>
      </div>
    </AppCard>

    <AppBackTop />
  </main>

  <AppSheet v-model:show="showSheet" title="操作面板" position="auto" :handle="sheetHandle">
    <div class="lume-col">
      <AppInput v-model="name" placeholder="重命名…" />
      <div class="lume-row">
        <AppButton block variant="primary" @click="showSheet = false">确定</AppButton>
        <AppButton block @click="showSheet = false">取消</AppButton>
      </div>
    </div>
  </AppSheet>

  <AppDialog v-model:show="showDialog" title="确认操作" message="这是一个对话框示例。">
    <template #footer>
      <AppButton variant="danger" @click="showDialog = false">删除</AppButton>
      <AppButton variant="primary" @click="showDialog = false">确认</AppButton>
    </template>
  </AppDialog>

  <AppSidebar
    v-model:show="showSidebar"
    :position="sidebarPosition === 'right' ? 'right' : 'left'"
    :ratio="sidebarRatioPct / 100"
    :drag-open="sidebarDragOpen"
    :drag-close="sidebarDragClose"
    :threshold="sidebarThresholdPct / 100"
    :shortcut="sidebarShortcut || false"
  >
    <div class="side-panel-demo">
      <div class="side-panel-head">
        <div class="side-panel-head-text">
          <strong>Lume 侧边栏</strong>
          <span>长按文件夹拖动排序</span>
        </div>
        <AppButton
          variant="ghost"
          size="sm"
          class="side-icon-btn"
          aria-label="关闭侧边栏"
          @click="showSidebar = false"
        >
          ×
        </AppButton>
      </div>

      <AppSortable v-model="folders" item-key="id" class="side-panel-sort">
        <template #default="{ item, dragging }">
          <AppButton
            block
            variant="default"
            class="side-folder-btn"
            :class="{ 'side-folder-btn--ghost': dragging }"
            @click="toast('打开文件夹：' + item.name, { type: 'info' })"
          >
            <span class="side-folder-dot" :style="{ background: item.color }" />
            <span class="side-folder-name">{{ item.name }}</span>
            <span class="side-folder-count">{{ item.count }}</span>
          </AppButton>
        </template>
      </AppSortable>

      <p class="side-panel-note">
        长按拖动可交换顺序，鼠标直接拖；按 {{ sidebarShortcut || '（未设置）' }} 可开合侧边栏。
      </p>
    </div>
  </AppSidebar>

  <AppDrawer v-model:show="showDrawer" position="bottom" size="55vh" :handle="sheetHandle">
    <div class="lume-col">
      <div style="font-weight: 600">底部抽屉 · AppDrawer</div>
      <p class="lume-muted" style="margin: 0; font-size: var(--lume-font-sm)">
        内容过长时抽屉内部可滚动；聚焦输入框弹出输入法时会自动保持在键盘上方可见。
      </p>
      <AppInput
        v-for="(_, i) in drawerFields"
        :key="i"
        v-model="drawerFields[i]"
        :label="`字段 ${i + 1}`"
        placeholder="输入内容…"
      />
      <AppButton block variant="primary" @click="showDrawer = false">关闭</AppButton>
    </div>
  </AppDrawer>

  <AppActionSheet
    v-model:show="showActions"
    :handle="sheetHandle"
    title="请选择操作"
    :actions="[
      { label: '分享' },
      { label: '复制链接' },
      { label: '删除', danger: true }
    ]"
    @select="onAction"
  />
</template>

<style scoped>
.swatch {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 2px solid var(--lume-border);
  cursor: pointer;
}
.side-panel-demo {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
.side-panel-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 6px 16px;
}
.side-panel-head-text {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
}
.side-panel-head-text strong {
  font-size: 15px;
  font-weight: 700;
}
.side-panel-head-text span {
  margin-top: 1px;
  color: var(--lume-muted);
  font-size: 11px;
}
.side-icon-btn.lume-btn {
  width: 30px;
  height: 30px;
  min-width: 0;
  display: inline-grid;
  place-items: center;
  flex: none;
  padding: 0;
  border-color: transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--lume-muted);
}
/* 间距与 flame-go SidebarPanel：side-nav gap 4px / nav-item 38px / padding 0 10px / gap 10px */
.side-panel-sort {
  gap: 4px;
}
.side-folder-btn.lume-btn {
  width: 100%;
  min-height: 38px;
  height: auto;
  justify-content: flex-start;
  gap: 10px;
  padding: 0 10px;
  border-color: color-mix(in srgb, var(--lume-border) 88%, transparent);
  border-radius: 9px;
  background: var(--lume-surface-2);
  color: var(--lume-muted);
  font-size: 13.5px;
  font-weight: 500;
}
.side-folder-btn.lume-btn:hover {
  border-color: color-mix(in srgb, var(--lume-primary) 35%, var(--lume-border));
  background: color-mix(in srgb, var(--lume-primary) 6%, var(--lume-surface-2));
  color: var(--lume-text);
}
.side-folder-btn--ghost.lume-btn {
  border-color: color-mix(in srgb, var(--lume-primary) 55%, var(--lume-border));
  background: var(--lume-surface);
  color: var(--lume-text);
  font-weight: 600;
}
.side-folder-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.side-folder-count {
  flex: none;
  color: var(--lume-muted);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.side-folder-dot {
  width: 7px;
  height: 7px;
  flex: none;
  margin: 0 5px;
  border-radius: 50%;
}
.select-trigger-btn.lume-btn {
  width: 100%;
  min-height: 42px;
  justify-content: space-between;
  padding: 0 12px;
  font-weight: 400;
}
.select-trigger-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.select-trigger-arrow {
  flex: none;
  color: var(--lume-muted);
  font-size: 11px;
}
.side-panel-note {
  margin: 8px 10px 0;
  color: var(--lume-muted);
  font-size: 10.5px;
  line-height: 1.5;
  opacity: 0.75;
}
</style>
