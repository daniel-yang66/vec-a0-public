"use client";

import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useRef, useEffect, useState } from "react";
import { LuArrowUp } from "react-icons/lu";
import { Windcomponent } from "../utils/Math";
import { ConvertWind } from "../utils/ConvertWeather";
import { motion } from "framer-motion";
import { DateTime } from "luxon";
const geomagnetism = require("geomagnetism");
import "../globals.css";
import { TbArrowsRandom } from "react-icons/tb";

export default function Runways({ info, runways, unit, targetTime }) {
  const map = useRef(null);
  const mapContainer = useRef(null);
  const sources = useRef(0);
  const popups = useRef([]);
  const [done, setDone] = useState(false);
  const [activeRwy, setActiveRwy] = useState();
  const [wind, setWind] = useState("current");
  const [calcRwy, setCalcRwy] = useState("0");
  const [activeRwyData, setActiveRwyData] = useState();

  const GetSliderPosition = () => {
    if (calcRwy) {
      return calcRwy === "1" ? 1 : 0;
    }
  };

  useEffect(() => {
    if (map.current || !mapContainer.current) return;
    mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/standard",
      config: {
        basemap: {
          lightPreset: "night",
          theme: "monochrome",
          showRoadLabels: false,
          showTransitLabels: false,
          showPedestrianRoads: false,
          colorAdminBoundaries: "#276ef5",
          showPointOfInterestLabels: false,
        },
      },
      projection: "globe",
      center: [-165, 33],
      zoom: 1.4,
      attributionControl: true,
    });

    map.current.on("style.load", () => {
      map.current.setFog({
        color: "rgb(13, 20, 40)",
        "high-color": "rgb(36, 60, 120)",
        "horizon-blend": 0.02,
        "space-color": "rgb(5, 8, 20)",
        "star-intensity": 0.4,
      });
    });
    map.current.on("load", () => {
      setDone(true);
    });
  }, []);

  useEffect(() => {
    if (!runways || !done) return;

    if (sources.current > 0) {
      for (let i = 0; i < sources.current; i++) {
        map.current.removeLayer(`runway${i}`);
        map.current.removeSource(`runway${i}`);
      }
    }

    if (popups.current.length > 0) {
      popups.current.forEach((p) => p.remove());
    }
    sources.current = 0;
    popups.current = [];
    setActiveRwyData(null);

    runways.forEach((rwy, i) => {
      if (
        rwy.le_longitude_deg &&
        rwy.le_latitude_deg &&
        rwy.he_longitude_deg &&
        rwy.he_latitude_deg &&
        rwy.closed === 0
      ) {
        sources.current += 1;

        const popupLe = new mapboxgl.Popup({
          closeButton: false,
          closeOnClick: false,

          offset: [0, -18],
          anchor: "bottom",
        })
          .setLngLat([rwy.le_longitude_deg, rwy.le_latitude_deg])
          .setHTML(`<div>${rwy.le_ident}</div>`)
          .addTo(map.current);

        const popupHe = new mapboxgl.Popup({
          closeButton: false,
          closeOnClick: false,
          className: "rwy-label",
          offset: [0, -18],
          anchor: "bottom",
        })
          .setLngLat([rwy.he_longitude_deg, rwy.he_latitude_deg])
          .setHTML(`<div>${rwy.he_ident}</div>`)
          .addTo(map.current);
        popups.current = [...popups.current, popupHe, popupLe];

        map.current.addSource(`runway${i}`, {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: [
                [rwy.he_longitude_deg, rwy.he_latitude_deg],
                [rwy.le_longitude_deg, rwy.le_latitude_deg],
              ],
            },
          },
        });

        map.current.addLayer({
          id: `runway${i}`,
          type: "line",
          source: `runway${i}`,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color": "lightskyblue",
            "line-emissive-strength": 1,
            "line-width": 4,
          },
        });
        map.current.jumpTo({
          center: [info.wx.info.longitude, info.wx.info.latitude],
          zoom: 13,
        });
      }
    });
  }, [runways, done]);

  useEffect(() => {
    if (!activeRwy || activeRwy === "" || !info) return;

    const data = info.wx.info.runways.filter((item, i) => {
      return (
        `${item.ident1.padStart(3, "0")}/${item.ident2.padStart(3, "0")}` ===
        activeRwy
      );
    })[0];

    const metrics = runways.filter((item, i) => {
      return (
        `${item.le_ident.padStart(3, "0")}/${item.he_ident.padStart(3, "0")}` ===
          activeRwy ||
        `${item.he_ident.padStart(3, "0")}/${item.le_ident.padStart(3, "0")}` ===
          activeRwy
      );
    })[0];
    const model = geomagnetism.model();
    let varData = model.point([info.wx.info.latitude, info.wx.info.longitude]);
    varData = varData.decl ? varData.decl : 0;

    let slope = "--";
    let lda = "--";
    if (
      metrics.he_elevation_ft &&
      metrics.le_elevation_ft &&
      metrics.length_ft
    ) {
      if (
        (calcRwy === "0"
          ? data.ident1.padStart(3, "0")
          : data.ident2.padStart(3, "0")) === metrics.le_ident.padStart(3, "0")
      ) {
        slope = (
          ((metrics.he_elevation_ft - metrics.le_elevation_ft) /
            data.length_ft) *
          100
        ).toFixed(2);
        lda =
          unit === "av" || unit === "imp"
            ? (
                data.length_ft - metrics.le_displaced_threshold_ft
              ).toLocaleString()
            : Math.round(
                (data.length_ft - metrics.le_displaced_threshold_ft) * 0.3048,
              ).toLocaleString();
      } else if (
        (calcRwy === "0"
          ? data.ident1.padStart(3, "0")
          : data.ident2.padStart(3, "0")) === metrics.he_ident.padStart(3, "0")
      ) {
        slope = (
          ((metrics.le_elevation_ft - metrics.he_elevation_ft) /
            data.length_ft) *
          100
        ).toFixed(2);
        lda =
          unit === "av" || unit === "imp"
            ? (
                data.length_ft - metrics.he_displaced_threshold_ft
              ).toLocaleString()
            : Math.round(
                (data.length_ft - metrics.he_displaced_threshold_ft) * 0.3048,
              ).toLocaleString();
      }
    }
    let vrbWind = false;

    let windComp = null;
    let windValue = null;

    if (wind === "current") {
      if (info.wx.wind_direction.repr === "VRB") {
        vrbWind = true;
      }
      windComp = Windcomponent(
        info.wx.wind_direction.value
          ? info.wx.wind_direction.value + varData
          : 0,
        calcRwy === "0" ? data.bearing1 : data.bearing2,
      );
      windValue =
        info.wx.wind_speed &&
        info.wx.wind_speed.value &&
        info.wx.wind_speed.value !== 0
          ? ConvertWind(
              info.wx.wind_speed ? info.wx.wind_speed.value : "--",
              info.wx.wind_gust ? info.wx.wind_gust.value : "--",
              info.wx.units.wind_speed,
              unit,
            )
          : 0;
    } else {
      for (let i = info.fcast.forecast.length - 1; i >= 0; i--) {
        const period = info.fcast.forecast[i];

        let ws;
        let wg;
        let wd;

        if (!period.wind_speed) {
          for (let index = i - 1; index >= 0; index--) {
            const period = info.fcast.forecast[index];
            if (
              period.wind_speed &&
              ((period.type === "FROM" && !period.probability) ||
                period.type === "BECMG")
            ) {
              ws = period.wind_speed.value;
              wg = period.wind_gust ? period.wind_gust.value : "--";
              wd =
                period.wind_direction && period.wind_direction.repr === "VRB"
                  ? "VRB"
                  : period.wind_direction && period.wind_direction.value
                    ? period.wind_direction.value
                    : 0;
              break;
            }
          }
        } else {
          ws = period.wind_speed.value;
          wg = period.wind_gust ? period.wind_gust.value : "--";
          wd =
            period.wind_direction && period.wind_direction.repr === "VRB"
              ? "VRB"
              : period.wind_direction && period.wind_direction.value
                ? period.wind_direction.value
                : 0;
        }

        const wind = ConvertWind(ws, wg, info.wx.units.wind_speed, unit);

        const start = DateTime.fromISO(
          period.type !== "BECMG"
            ? i === 0
              ? info.fcast.start_time.dt
              : period.start_time.dt
            : period.transition_start.dt,
          { zone: "UTC" },
        );
        const end = DateTime.fromISO(
          i === 0 ? info.fcast.end_time.dt : period.end_time.dt,
          {
            zone: "UTC",
          },
        );

        if (
          DateTime.fromISO(targetTime, {
            zone: "UTC",
          }) >= start &&
          DateTime.fromISO(targetTime, {
            zone: "UTC",
          }) <= end
        ) {
          if (wd === "VRB") {
            vrbWind = true;
          }
          windComp = Windcomponent(
            wd ? wd + varData : 0,
            calcRwy === "0" ? data.bearing1 : data.bearing2,
          );
          windValue = wind;

          break;
        }
      }
    }

    setActiveRwyData({
      data: data,
      lda: lda,
      slope: slope,
      metrics: metrics,
      wc: windComp,
      wv: windValue,
      vrb: vrbWind,
    });
  }, [activeRwy, calcRwy, wind]);

  return (
    <div className="relative">
      <div
        id="map-container"
        ref={mapContainer}
        className="rounded-lg w-[96vw] md:w-[50vw] h-[50vh] md:h-[60vh]"
      />

      <div className={`flex flex-col gap-2 absolute top-1 left-1`}>
        <select
          onChange={(e) => setActiveRwy(e.target.value)}
          className={`bg-blue-900 text-center text-slate-300 font-semibold rounded-lg hover:cursor-pointer p-2 text-md`}
        >
          <option value={""}>SELECT RWY</option>
          {info.wx.info.runways.map((item, i) => {
            return (
              <option
                value={`${item.ident1.padStart(3, "0")}/${item.ident2.padStart(3, "0")}`}
                key={item.ident1}
              >{`${item.ident1} / ${item.ident2}`}</option>
            );
          })}
        </select>
        {activeRwyData && activeRwy !== "" ? (
          <div className="flex flex-col gap-2 p-4 bg-blue-900 rounded-lg font-semibold text-slate-300 text-md">
            <div className="flex gap-2 items-baseline">
              <p className="text-sm text-slate-400">Len:</p>
              <p>
                {unit === "av" || unit === "imp"
                  ? activeRwyData.data.length_ft.toLocaleString()
                  : Math.round(
                      activeRwyData.data.length_ft * 0.3048,
                    ).toLocaleString()}
                {unit === "av" || unit === "imp" ? " ft" : " m"}
              </p>
            </div>
            <div className="flex gap-2 items-baseline">
              <p className="text-sm text-slate-400">Wid:</p>
              <p>
                {unit === "av" || unit === "imp"
                  ? activeRwyData.data.width_ft.toLocaleString()
                  : Math.round(
                      activeRwyData.data.width_ft * 0.3048,
                    ).toLocaleString()}
                {unit === "av" || unit === "imp" ? " ft" : " m"}
              </p>
            </div>
            <div className="flex gap-2 items-baseline">
              <p className="text-sm text-slate-400">Surf:</p>
              <p>
                {activeRwyData.data.surface
                  ? activeRwyData.data.surface.toUpperCase()
                  : "N/A"}
              </p>
            </div>
            <div className="flex gap-2 items-baseline">
              <p className="text-sm text-slate-400">Lights:</p>
              <p>{activeRwyData.data.lights ? "True" : "False"}</p>
            </div>

            <div
              className={`flex w-full items-center justify-self-center h-6 bg-slate-500 rounded-md relative mt-2 mb-2 font-semibold`}
            >
              <motion.div
                className="absolute bg-linear-to-br from-slate-700 to-blue-700 rounded-md shadow-sm w-1/2 h-full "
                initial={false}
                animate={{
                  x: GetSliderPosition() * 100 + "%",
                  width: "50%",
                }}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 30,
                }}
              />

              <div
                onClick={() => {
                  setCalcRwy("0");
                }}
                className="flex justify-center items-center transition-colors duration-200 relative z-20 w-1/2"
              >
                <div className="flex gap-2 items-center">
                  {activeRwyData.data.ident1}
                </div>
              </div>
              <div
                onClick={() => {
                  setCalcRwy("1");
                }}
                className="flex justify-center items-center transition-colors duration-200 relative z-20 w-1/2"
              >
                <div className="flex gap-2 items-center">
                  {activeRwyData.data.ident2}
                </div>
              </div>
            </div>
            <div className="flex gap-2 items-baseline">
              <p className="text-sm text-slate-400">LDA:</p>
              <p>
                {activeRwyData.lda}
                {unit === "av" || unit === "imp" ? " ft" : " m"}
              </p>
            </div>
            <div className="flex gap-2 items-baseline">
              <p className="text-sm text-slate-400">Slope:</p>
              <p>{`${activeRwyData.slope} %`}</p>
            </div>

            <select
              onChange={(e) => setWind(e.target.value)}
              className={`h-6 bg-blue-500 text-center text-slate-900 font-semibold rounded-lg hover:cursor-pointer px-2 text-sm`}
            >
              <option value={"current"}>Latest Wind</option>
              <option value={"fcast"}>Fcast Wind</option>
            </select>

            {!activeRwyData.vrb ? (
              <div className="flex gap-2 items-center">
                <div className="flex items-center">
                  <LuArrowUp
                    className="text-[18px] text-slate-400"
                    style={{
                      rotate: `${activeRwyData.wc && activeRwyData.wc.h <= 0 ? "" : "-"}90deg`,
                    }}
                  />
                  <p>
                    {activeRwyData.wv
                      ? Math.abs(
                          Math.round(
                            (activeRwyData.wv.wg !== "--"
                              ? activeRwyData.wv.wg
                              : activeRwyData.wv.ws) * activeRwyData.wc.h,
                          ) || 0,
                        )
                      : "--"}
                    {unit === "av" || unit === "imp"
                      ? unit === "av"
                        ? "kt"
                        : "mph"
                      : "kph"}
                  </p>
                </div>
                <div className="flex items-center">
                  <LuArrowUp
                    className={`text-[18px] ${activeRwyData.wc ? (activeRwyData.wc.v <= 0 ? "text-red-400" : "text-emerald-400") : "text-slate-400"}`}
                    style={{
                      rotate: `${activeRwyData.wc && activeRwyData.wc.v <= 0 ? 0 : 180}deg`,
                    }}
                  />
                  <p>
                    {activeRwyData.wv
                      ? Math.abs(
                          Math.round(
                            (activeRwyData.wv.wg !== "--"
                              ? activeRwyData.wv.wg
                              : activeRwyData.wv.ws) * activeRwyData.wc.v,
                          ) || 0,
                        )
                      : "--"}
                    {unit === "av" || unit === "imp"
                      ? unit === "av"
                        ? "kt"
                        : "mph"
                      : "kph"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex gap-2 items-center">
                <p>
                  Wind:{" "}
                  {activeRwyData.wv
                    ? activeRwyData.wv.wg !== "--"
                      ? activeRwyData.wv.wg
                      : activeRwyData.wv.ws
                    : "--"}
                  {unit === "av" || unit === "imp"
                    ? unit === "av"
                      ? "kt"
                      : "mph"
                    : "kph"}
                </p>
                <TbArrowsRandom className="text-[22px] text-blue-400" />
              </div>
            )}
          </div>
        ) : (
          <></>
        )}
      </div>
    </div>
  );
}
