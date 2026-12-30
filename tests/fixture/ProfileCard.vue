<script setup lang="ts">
/** User profile card. */
defineProps<{
  /** Display name. */
  displayName: string
}>()
defineEmits<{ save: [id: number] }>()
</script>
<template><div>{{ displayName }}</div></template>
