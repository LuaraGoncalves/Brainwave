<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { formatCompactCurrency, formatCurrency, formatPeriodLabel } from '../utils/format'

const props = withDefaults(defineProps<{
  type: string
  labels: string[]
  values: number[]
  height?: number
}>(), { height: 300 })

const gradientId = `area-${useId()}`
const hovered = ref<number | null>(null)

const max = computed(() => {
  const peak = Math.max(0, ...props.values)
  if (!peak) return 1
  // Round the axis up to a "nice" number so gridlines read cleanly.
  const magnitude = 10 ** Math.floor(Math.log10(peak))
  return Math.ceil(peak / magnitude) * magnitude
})

const ticks = computed(() => [1, 0.75, 0.5, 0.25, 0].map((ratio) => ({
  ratio,
  label: formatCompactCurrency(max.value * ratio),
})))

const displayLabels = computed(() => props.labels.map(formatPeriodLabel))
const isLine = computed(() => props.type === 'line')

const points = computed(() => props.values.map((value, index) => ({
  x: props.values.length === 1 ? 50 : (index / (props.values.length - 1)) * 100,
  y: 100 - (value / max.value) * 100,
})))

const hoveredPoint = computed(() => {
  if (hovered.value === null) return null
  const point = points.value[hovered.value]
  if (!point) return null
  return { ...point, label: displayLabels.value[hovered.value] ?? '', value: props.values[hovered.value] ?? 0 }
})

const linePath = computed(() => points.value.map((p) => `${p.x},${p.y}`).join(' '))
const areaPath = computed(() => `0,100 ${linePath.value} 100,100`)

const showEveryNthLabel = computed(() => Math.max(1, Math.ceil(props.labels.length / 8)))
</script>

<template>
  <div class="chart" :style="{ height: `${height}px` }" role="img" :aria-label="`Gráfico com ${values.length} valores`">
    <div class="axis-y">
      <span v-for="tick in ticks" :key="tick.ratio">{{ tick.label }}</span>
    </div>

    <div class="plot">
      <div class="gridlines">
        <span v-for="tick in ticks" :key="tick.ratio" :style="{ top: `${(1 - tick.ratio) * 100}%` }"></span>
      </div>

      <template v-if="isLine">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient :id="gradientId" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stop-color="#d4ad67" stop-opacity="0.42" />
              <stop offset="100%" stop-color="#d4ad67" stop-opacity="0" />
            </linearGradient>
          </defs>
          <polygon :points="areaPath" :fill="`url(#${gradientId})`" />
          <polyline :points="linePath" fill="none" stroke="#f2d493" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        </svg>
        <div class="absolute inset-0 flex">
          <button
            v-for="(value, index) in values"
            :key="index"
            type="button"
            class="hit"
            :aria-label="`${displayLabels[index]}: ${formatCurrency(value)}`"
            @mouseenter="hovered = index"
            @focus="hovered = index"
            @mouseleave="hovered = null"
            @blur="hovered = null"
          ></button>
        </div>
        <span
          v-for="(point, index) in points"
          :key="`dot-${index}`"
          class="dot"
          :class="{ active: hovered === index }"
          :style="{ left: `${point.x}%`, top: `${point.y}%` }"
        ></span>
        <div
          v-if="hoveredPoint"
          class="tooltip"
          :style="{ left: `${hoveredPoint.x}%`, top: `${hoveredPoint.y}%` }"
        >
          <small>{{ hoveredPoint.label }}</small>
          <strong>{{ formatCurrency(hoveredPoint.value) }}</strong>
        </div>
      </template>

      <div v-else class="bars">
        <div
          v-for="(value, index) in values"
          :key="index"
          class="bar"
          tabindex="0"
          :aria-label="`${displayLabels[index]}: ${formatCurrency(value)}`"
          @mouseenter="hovered = index"
          @mouseleave="hovered = null"
          @focus="hovered = index"
          @blur="hovered = null"
        >
          <span class="bar-value" :class="{ visible: hovered === index || values.length <= 6 }">{{ formatCompactCurrency(value) }}</span>
          <div class="bar-fill" :class="{ active: hovered === index }" :style="{ height: `${Math.max((value / max) * 100, 1.5)}%` }"></div>
        </div>
      </div>
    </div>

    <div v-if="isLine" class="axis-x line">
      <span
        v-for="(label, index) in displayLabels"
        :key="index"
        :class="{ invisible: index % showEveryNthLabel !== 0 }"
        :style="{ left: `${points[index]?.x ?? 0}%` }"
      >{{ label }}</span>
    </div>
    <div v-else class="axis-x">
      <span v-for="(label, index) in displayLabels" :key="index" :title="label">{{ label }}</span>
    </div>
  </div>
</template>

<style scoped>
.chart {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: 1fr auto;
  column-gap: 12px;
  row-gap: 10px;
}

.axis-y {
  color: #7f786a;
  display: flex;
  flex-direction: column;
  font-size: 10px;
  justify-content: space-between;
  margin: -6px 0;
  text-align: right;
}

.plot {
  border-bottom: 1px solid rgba(202, 163, 92, 0.28);
  position: relative;
}

.gridlines > span {
  border-top: 1px dashed rgba(202, 163, 92, 0.1);
  left: 0;
  position: absolute;
  right: 0;
}

.hit {
  flex: 1;
  height: 100%;
}

.hit:focus-visible {
  outline-offset: -2px;
}

.dot {
  background: #0d0d0a;
  border: 2px solid #f2d493;
  border-radius: 999px;
  height: 8px;
  pointer-events: none;
  position: absolute;
  transform: translate(-50%, -50%);
  transition: transform 0.15s;
  width: 8px;
}

.dot.active {
  background: #f2d493;
  box-shadow: 0 0 0 6px rgba(242, 212, 147, 0.16);
  transform: translate(-50%, -50%) scale(1.3);
}

.tooltip {
  background: #17160f;
  border: 1px solid rgba(202, 163, 92, 0.4);
  border-radius: 10px;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
  padding: 8px 12px;
  pointer-events: none;
  position: absolute;
  transform: translate(-50%, calc(-100% - 14px));
  white-space: nowrap;
  z-index: 2;
}

.tooltip small {
  color: #9a927f;
  display: block;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.12em;
}

.tooltip strong {
  color: #fff7e6;
  font-size: 13px;
  font-weight: 600;
}

.bars {
  align-items: flex-end;
  display: flex;
  gap: clamp(8px, 2.5vw, 24px);
  height: 100%;
  padding: 0 4px;
}

.bar {
  align-items: center;
  display: flex;
  flex: 1;
  flex-direction: column;
  height: 100%;
  justify-content: flex-end;
  min-width: 0;
  outline: none;
}

.bar-value {
  color: #f2d493;
  font-size: 11px;
  font-weight: 500;
  margin-bottom: 6px;
  opacity: 0;
  transition: opacity 0.15s;
  white-space: nowrap;
}

.bar-value.visible {
  opacity: 1;
}

.bar-fill {
  background: linear-gradient(180deg, #f2d493 0%, #a98143 100%);
  border-radius: 6px 6px 0 0;
  box-shadow: 0 0 22px rgba(202, 163, 92, 0.14);
  transform-origin: bottom;
  transition: filter 0.15s, height 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
  width: min(100%, 72px);
}

.bar-fill.active,
.bar:focus-visible .bar-fill {
  filter: brightness(1.15);
}

.axis-x {
  color: #9a927f;
  display: flex;
  font-size: 11px;
  gap: clamp(8px, 2.5vw, 24px);
  grid-column: 2;
  justify-content: space-between;
  padding: 0 4px;
}

.axis-x.line {
  height: 16px;
  position: relative;
}

.axis-x.line span {
  flex: none;
  position: absolute;
  transform: translateX(-50%);
}

.axis-x.line span:first-child {
  transform: none;
}

.axis-x.line span:last-child {
  transform: translateX(-100%);
}

.axis-x span {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
