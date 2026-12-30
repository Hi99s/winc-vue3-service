<script setup lang="ts">
import type { User } from './types'
const user: User = { name: 'Vue' }
</script>
<template>{{ user.name.toUpperCase() }}</template>
