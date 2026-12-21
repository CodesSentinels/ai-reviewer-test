<script setup>
import { calculatePrice } from './changed-signature.js'
const displayed = calculatePrice(2500)
</script>
<template>{{ displayed }}</template>
