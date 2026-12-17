<template>
  <div class="trace-map-container">
    <div id="map" ref="mapContainer"></div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet icon issue in Webpack/Vite
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl,
  iconUrl,
  shadowUrl,
});

const props = defineProps<{
  points: { lat: number; lng: number; info?: string; type?: string }[]
}>();

const mapContainer = ref<HTMLElement | null>(null);
let map: L.Map | null = null;
let markers: L.LayerGroup | null = null;

const initMap = () => {
  if (!mapContainer.value) return;

  // Default to Beijing
  map = L.map(mapContainer.value).setView([39.9042, 116.4074], 11);

  // Support offline tiles via global config or fallback to OSM
  // @ts-ignore
  const tileUrl = window.OFFLINE_MAP_TILES || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  
  L.tileLayer(tileUrl, {
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  markers = L.layerGroup().addTo(map);
  
  updateMarkers();
};

const updateMarkers = () => {
  if (!map || !markers) return;
  markers.clearLayers();

  if (!props.points || props.points.length === 0) return;

  const bounds = L.latLngBounds([]);

  props.points.forEach(p => {
    const marker = L.marker([p.lat, p.lng]);
    if (p.info) {
      marker.bindPopup(p.info);
    }
    markers!.addLayer(marker);
    bounds.extend([p.lat, p.lng]);
  });

  if (props.points.length > 0) {
    map.fitBounds(bounds, { padding: [50, 50] });
  }
};

watch(() => props.points, () => {
  updateMarkers();
}, { deep: true });

onMounted(() => {
  initMap();
});

onUnmounted(() => {
  if (map) {
    map.remove();
    map = null;
  }
});
</script>

<style scoped>
.trace-map-container {
  width: 100%;
  height: 100%;
  position: relative;
}

#map {
  width: 100%;
  height: 100%;
  z-index: 1;
}
</style>
