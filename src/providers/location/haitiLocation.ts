import * as Location from "expo-location";
import { Platform } from "react-native";

export interface HaitiDepartmentCenter {
  key: string;
  lat: number;
  lng: number;
}

export const HAITI_DEPARTMENT_CENTERS: readonly HaitiDepartmentCenter[] = [
  { key: "West", lat: 18.54, lng: -72.33 },
  { key: "Artibonite", lat: 19.45, lng: -72.68 },
  { key: "North", lat: 19.76, lng: -72.2 },
  { key: "North-East", lat: 19.55, lng: -71.73 },
  { key: "North-West", lat: 19.94, lng: -72.83 },
  { key: "South", lat: 18.2, lng: -73.75 },
  { key: "South-East", lat: 18.23, lng: -72.53 },
  { key: "Centre", lat: 19.15, lng: -72.02 },
  { key: "Grande'Anse", lat: 18.62, lng: -74.08 },
  { key: "Nippes", lat: 18.44, lng: -73.09 },
] as const;

export interface DetectHaitiDepartmentResult {
  status: "in_haiti" | "outside_haiti" | "denied" | "error";
  department?: string;
}

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function isInsideHaitiBoundingBox(lat: number, lng: number): boolean {
  return lat >= 17.95 && lat <= 20.15 && lng >= -74.55 && lng <= -71.6;
}

export function findNearestHaitiDepartment(lat: number, lng: number): string {
  let nearestKey = "West";
  let minDistance = Number.POSITIVE_INFINITY;

  for (const center of HAITI_DEPARTMENT_CENTERS) {
    const dist = haversineKm(lat, lng, center.lat, center.lng);
    if (dist < minDistance) {
      minDistance = dist;
      nearestKey = center.key;
    }
  }

  return nearestKey;
}

/**
 * 100% offline GPS detection of whether the user is inside Haiti and, if so,
 * which of Haiti's 10 departments is closest using Haversine distance.
 */
export async function detectHaitiDepartment(): Promise<DetectHaitiDepartmentResult> {
  if (Platform.OS === "web") {
    return { status: "error" };
  }

  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== "granted") {
      return { status: "denied" };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    const { latitude, longitude } = position.coords;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      return { status: "error" };
    }

    if (!isInsideHaitiBoundingBox(latitude, longitude)) {
      return { status: "outside_haiti" };
    }

    const department = findNearestHaitiDepartment(latitude, longitude);
    return { status: "in_haiti", department };
  } catch {
    return { status: "error" };
  }
}
