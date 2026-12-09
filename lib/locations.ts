/** Predefined start points (avoids a paid geocoder). Add rows to expand coverage. */
export const LOCATIONS = [
  { name: "Santa Barbara", lat: 34.4208, lon: -119.6982 },
  { name: "Ventura", lat: 34.2805, lon: -119.2945 },
  { name: "Malibu", lat: 34.0359, lon: -118.689 },
  { name: "Santa Monica", lat: 34.0195, lon: -118.4912 },
  { name: "Manhattan Beach", lat: 33.8847, lon: -118.4109 },
  { name: "Long Beach", lat: 33.7701, lon: -118.1937 },
  { name: "Huntington Beach", lat: 33.6595, lon: -117.9988 },
  { name: "Newport Beach", lat: 33.6189, lon: -117.9298 },
  { name: "San Clemente", lat: 33.427, lon: -117.612 },
  { name: "Oceanside", lat: 33.1959, lon: -117.3795 },
  { name: "Encinitas", lat: 33.037, lon: -117.292 },
  { name: "La Jolla", lat: 32.8328, lon: -117.2713 },
  { name: "San Diego", lat: 32.7157, lon: -117.1611 },
] as const;

export const findLocation = (name: string) => LOCATIONS.find((l) => l.name === name);
