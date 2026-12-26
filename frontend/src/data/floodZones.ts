import type { FeatureCollection, Polygon } from "geojson";

/**
 * SIMULATED inundation polygons for demonstration only. They loosely follow the Yamuna
 * floodplain (Delhi) and the Vishwamitri river (Vadodara) but are NOT hydrological model output.
 */
export const FLOOD_ZONES: FeatureCollection<Polygon, { name: string; regionId: string; level: "high" | "moderate" }> = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { name: "Yamuna floodplain — north (simulated)", regionId: "delhi", level: "high" },
      geometry: { type: "Polygon", coordinates: [[[77.222, 28.735], [77.236, 28.738], [77.247, 28.712], [77.252, 28.69], [77.249, 28.668], [77.241, 28.655], [77.232, 28.66], [77.234, 28.684], [77.228, 28.705], [77.222, 28.735]]] },
    },
    {
      type: "Feature",
      properties: { name: "Yamuna floodplain — central (simulated)", regionId: "delhi", level: "high" },
      geometry: { type: "Polygon", coordinates: [[[77.241, 28.655], [77.252, 28.652], [77.262, 28.632], [77.266, 28.61], [77.27, 28.59], [77.258, 28.588], [77.252, 28.61], [77.246, 28.632], [77.238, 28.646], [77.241, 28.655]]] },
    },
    {
      type: "Feature",
      properties: { name: "Mayur Vihar low-lying pocket (simulated)", regionId: "delhi", level: "moderate" },
      geometry: { type: "Polygon", coordinates: [[[77.282, 28.612], [77.298, 28.614], [77.302, 28.6], [77.287, 28.596], [77.282, 28.612]]] },
    },
    {
      type: "Feature",
      properties: { name: "Yamuna floodplain — Okhla (simulated)", regionId: "delhi", level: "moderate" },
      geometry: { type: "Polygon", coordinates: [[[77.27, 28.59], [77.285, 28.58], [77.302, 28.56], [77.31, 28.535], [77.298, 28.532], [77.288, 28.555], [77.274, 28.574], [77.262, 28.586], [77.27, 28.59]]] },
    },
    {
      type: "Feature",
      properties: { name: "Vishwamitri — Akota/Kalaghoda (simulated)", regionId: "vadodara", level: "high" },
      geometry: { type: "Polygon", coordinates: [[[73.158, 22.33], [73.17, 22.335], [73.182, 22.322], [73.19, 22.31], [73.184, 22.296], [73.172, 22.288], [73.164, 22.296], [73.17, 22.31], [73.162, 22.32], [73.158, 22.33]]] },
    },
    {
      type: "Feature",
      properties: { name: "Vishwamitri — Manjalpur (simulated)", regionId: "vadodara", level: "moderate" },
      geometry: { type: "Polygon", coordinates: [[[73.176, 22.284], [73.19, 22.282], [73.2, 22.266], [73.19, 22.256], [73.178, 22.266], [73.176, 22.284]]] },
    },
    {
      type: "Feature",
      properties: { name: "Karelibaug pocket (simulated)", regionId: "vadodara", level: "moderate" },
      geometry: { type: "Polygon", coordinates: [[[73.192, 22.33], [73.206, 22.332], [73.209, 22.318], [73.196, 22.314], [73.192, 22.33]]] },
    },
  ],
};
