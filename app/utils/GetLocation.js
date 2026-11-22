"use client";
import DayNight from "./UserDayStatus";

export function RetrieveLocation(darkFunc, coords) {
  if (coords) {
    darkFunc((prev) => {
      return {
        ...prev,
        dark: DayNight(coords.lat, coords.lon),
      };
    });
    localStorage.setItem("dark", DayNight(coords.lat, coords.lon));
  } else {
    return false;
  }
}
