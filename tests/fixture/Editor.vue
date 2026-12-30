<script setup lang="ts">
import ProfileCard from './ProfileCard.vue'
/**
 * Persist the selected profile.
 * @param id Profile identifier.
 */
function persist(id: number) { return id }
</script>
<template>
  <ProfileCard display-name="Ada" @save="persist" v-if="true" />
</template>
