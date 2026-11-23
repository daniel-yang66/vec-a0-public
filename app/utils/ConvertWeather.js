import {
  WiCloudy,
  WiDayCloudy,
  WiDayFog,
  WiDayRain,
  WiDaySnow,
  WiDaySunny,
  WiDaySunnyOvercast,
  WiDayThunderstorm,
  WiNightAltCloudy,
  WiNightAltPartlyCloudy,
  WiNightClear,
  WiNightFog,
  WiNightRain,
  WiNightSnow,
  WiNightThunderstorm,
} from "react-icons/wi";

import { getSunrise, getSunset } from "sunrise-sunset-js";
import { DateTime } from "luxon";

export function ConvertWeather(clouds, codes, info, tz, time) {
  let sunrise = getSunrise(info.info.latitude, info.info.longitude);
  let sunset = getSunset(info.info.latitude, info.info.longitude);

  sunrise = DateTime.fromJSDate(sunrise, { zone: tz });
  sunset = DateTime.fromJSDate(sunset, { zone: tz });

  sunrise = `${String(sunrise.hour).padStart(2, "0")}:${String(
    sunrise.minute,
  ).padStart(2, "0")}`;
  sunset = `${String(sunset.hour).padStart(2, "0")}:${String(
    sunset.minute,
  ).padStart(2, "0")}`;

  let currentTime = `${String(DateTime.now().setZone(tz).hour).padStart(
    2,
    "0",
  )}:${String(DateTime.now().setZone(tz).minute).padStart(2, "0")}`;
  if (time) {
    currentTime = time;
  }

  let night = true;
  if (currentTime > sunrise && currentTime < sunset) night = false;
  let ceiling = "--";

  let condition = "Fair";
  let conditions = [];
  let symbol = night ? (
    <WiNightClear className="text-[56px] text-blue-400" />
  ) : (
    <WiDaySunny className="text-[56px] text-blue-400" />
  );
  if (clouds) {
    clouds.some((cloud) => {
      if (
        (cloud.type === "BKN" || cloud.type === "OVC" || cloud.type === "VV") &&
        cloud.altitude
      ) {
        ceiling = Math.round(cloud.altitude * 100).toLocaleString();
        return true;
      }
    });
  }

  if (codes && clouds && codes.length === 0 && clouds.length > 0) {
    clouds.forEach((cloud) => {
      if (cloud.type === "SCT" || cloud.type === "FEW") {
        condition = "Fair";
        symbol = night ? (
          <WiNightAltPartlyCloudy className="text-[56px] text-blue-400 shrink-0" />
        ) : (
          <WiDaySunnyOvercast className="text-[56px] text-blue-400" />
        );
      } else if (cloud.type === "OVC" || cloud.type === "VV") {
        condition = "Overcast";
        symbol = <WiCloudy className="text-[56px] text-blue-400" />;
      } else if (cloud.type === "BKN") {
        condition = "Cloudy";
        symbol = night ? (
          <WiNightAltCloudy className="text-[56px] text-blue-400" />
        ) : (
          <WiDayCloudy className="text-[56px] text-blue-400" />
        );
      }
    });
  } else {
    if (codes && codes.length > 0) {
      codes.forEach((code) => {
        conditions.push(code.value);
        if (
          code.repr.includes("RA") ||
          code.repr.includes("DZ") ||
          code.repr.includes("SH")
        ) {
          symbol = night ? (
            <WiNightRain className="text-[56px] text-blue-400" />
          ) : (
            <WiDayRain className="text-[56px] text-blue-400" />
          );
        } else if (
          code.repr.includes("SN") ||
          code.repr.includes("GR") ||
          code.repr.includes("GS") ||
          code.repr.includes("SG") ||
          code.repr.includes("IC") ||
          code.repr.includes("PL")
        ) {
          symbol = night ? (
            <WiNightSnow className="text-[56px] text-blue-400" />
          ) : (
            <WiDaySnow className="text-[56px] text-blue-400" />
          );
        } else if (
          code.repr.includes("FG") ||
          code.repr.includes("BR") ||
          code.repr.includes("HZ") ||
          code.repr.includes("FU") ||
          code.repr.includes("SA") ||
          code.repr.includes("DU")
        ) {
          symbol = night ? (
            <WiNightFog className="text-[56px] text-blue-400" />
          ) : (
            <WiDayFog className="text-[56px] text-blue-400" />
          );
        } else if (code.repr.includes("TS")) {
          symbol = night ? (
            <WiNightThunderstorm className="text-[56px] text-blue-400" />
          ) : (
            <WiDayThunderstorm className="text-[56px] text-blue-400" />
          );
        }
      });
    }
  }
  condition = conditions.length > 0 ? conditions.join("/") : condition;
  return {
    ceiling: ceiling,
    symbol: symbol,
    condition: condition,
    sunrise: sunrise,
    sunset: sunset,
  };
}

export function ConvertWind(ws, wg, wUnit, unit) {
  if ((wUnit === "mps" || wUnit === "m/s") & (unit === "av")) {
    ws = Math.round(ws * 1.944);
    wg = wg !== "--" ? Math.round(wg * 1.944) : "--";
  } else if ((wUnit === "mps" || wUnit === "m/s") & (unit === "met")) {
    ws = Math.round(ws * 3.6);
    wg = wg !== "--" ? Math.round(wg * 3.6) : "--";
  } else if ((wUnit === "mps" || wUnit === "m/s") & (unit === "imp")) {
    ws = Math.round(ws * 2.237);
    wg = wg !== "--" ? Math.round(wg * 2.237) : "--";
  } else if (wUnit === "kt" && unit === "met") {
    ws = Math.round(ws * 1.852);
    wg = wg !== "--" ? Math.round(wg * 1.852) : "--";
  } else if (wUnit === "kt" && unit === "imp") {
    ws = Math.round(ws * 1.15);
    wg = wg !== "--" ? Math.round(wg * 1.15) : "--";
  } else if ((wUnit === "kph" || wUnit === "km/h") && unit === "av") {
    ws = Math.round(ws * 0.54);
    wg = wg !== "--" ? Math.round(wg * 0.54) : "--";
  } else if ((wUnit === "kph" || wUnit === "km/h") && unit === "imp") {
    ws = Math.round(ws * 0.62);
    wg = wg !== "--" ? Math.round(wg * 0.62) : "--";
  }

  return {
    ws: ws,
    wg: wg,
  };
}
