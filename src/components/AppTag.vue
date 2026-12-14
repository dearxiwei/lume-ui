<script setup lang="ts">
withDefaults(
  defineProps<{
    variant?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
    /** 尺寸：sm 更紧凑 / md 默认 / lg 更大 */
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { variant: 'default', size: 'md' }
)
</script>

<template>
  <span class="lume-tag" :class="[`lume-tag--${variant}`, `lume-tag--${size}`]"><slot /></span>
</template>

<style scoped>
.lume-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  flex-shrink: 0;
  width: max-content;
  white-space: nowrap;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: var(--lume-font-sm);
  line-height: 1.6;
  border: 1px solid var(--lume-border);
  background: var(--lume-surface-2);
  color: var(--lume-text);
}
.lume-tag--primary { border-color: var(--lume-primary); color: var(--lume-primary); background: transparent; }
.lume-tag--success { border-color: var(--lume-success); color: var(--lume-success); background: transparent; }
.lume-tag--warning { border-color: var(--lume-warning); color: var(--lume-warning); background: transparent; }
.lume-tag--danger { border-color: var(--lume-danger); color: var(--lume-danger); background: transparent; }
.lume-tag--sm { padding: 0 6px; font-size: 11px; line-height: 1.55; }
.lume-tag--md { padding: 1px 8px; font-size: var(--lume-font-sm); line-height: 1.6; }
.lume-tag--lg { padding: 2px 10px; font-size: var(--lume-font); line-height: 1.6; }
</style>
