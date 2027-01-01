"use client";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { useRef, useEffect, useState, memo } from "react";
import { greatCircle, point, buffer, bbox, coordAll } from "@turf/turf";
import { DateTime } from "luxon";
import AirSig from "../api/AirSig";
import Pirep from "../api/Pirep";
import WindsAloft from "../api/UpperAir";
import GeoJSONTerminator from "@webgeodatavore/geojson.terminator";
import { IoIosArrowForward } from "react-icons/io";
import {
  ConvertAlt,
  ConvertMb,
  ConvertSpeed,
  ConvertTemp,
} from "../utils/UnitConversion";
import { FormatTimeDiff } from "../utils/FlightFunctions";
import { ConvertWind } from "../utils/ConvertWeather";
import { loadUsBundledAirspace } from "@squawk/airspace-data/browser";
import { createAirspaceResolver } from "@squawk/airspace/browser";
import { Notify } from "../utils/Toast";
import { AircraftType } from "../utils/General";
import TurbComponents from "../api/TurbComponents";
import { PreProcessWaypoints, ProcessTurbComp } from "../utils/ProcessTurbComp";
import "../globals.css";

export default memo(function Map({
  flight,
  airports,
  unit,
  flightNo,
  route,
  refreshTracker,
}) {
  const map = useRef(null);
  const mapContainer = useRef(null);
  const markers = useRef([]);
  const aSigMarkers = useRef([]);
  const sigCounter = useRef(0);
  const airspMarkers = useRef([]);
  const [radar, setRadar] = useState("off");
  const [turb, setTurb] = useState("off");
  const [advType, setAdvType] = useState();
  const [expand, setExpand] = useState(false);
  const [done, setDone] = useState(false);
  const [dayNight, setDayNight] = useState("on");
  const [aSig, setASig] = useState();
  const [airspace, setAirspace] = useState();
  const [pirep, setPireps] = useState();
  const [showWind, setShowWind] = useState("off");
  const [winds, setWinds] = useState({ data: null, alt: null });
  const [turbComp, setTurbComp] = useState({ data: null, alt: null });
  const [refreshWeather, setRefreshWeather] = useState(false);
  const lastFlightId = useRef(null);
  const lastWeatherRefresh = useRef(Date.now());
  const storedWinds = useRef([]);
  const currentFlightId = useRef(null);
  const windStart = useRef();
  const refreshTrackerInternal = useRef(0);
  const isWeatherRefresh = useRef(false);
  const storedTurb = useRef([]);

  async function RetrieveAirSig() {
    const aSigData = await AirSig();
    setASig(aSigData);
  }

  function BuildWindGeo(filteredWinds, altitude) {
    return {
      type: "FeatureCollection",
      features: filteredWinds.map((item, i) => {
        const vComp = item[`VGRD|${altitude}|`];
        const hComp = item[`UGRD|${altitude}|`];
        const tmp = ConvertTemp(unit, item[`TMP|${altitude}|`], "winds");
        const totWindTemp = Math.sqrt(vComp ** 2 + hComp ** 2);
        const totWind = ConvertWind(
          Math.sqrt(vComp ** 2 + hComp ** 2),
          "--",
          "m/s",
          unit,
        );
        const rotate = -Math.round(Math.atan2(vComp, hComp) * (180 / Math.PI));

        let icon;
        if (totWindTemp < 2) {
          icon = "wind-low";
        } else if (totWindTemp >= 2 && totWindTemp < 6) {
          icon = "wind-low-mid";
        } else if (totWindTemp >= 6 && totWindTemp < 12) {
          icon = "wind-mid";
        } else if (totWindTemp >= 12 && totWindTemp < 20) {
          icon = "wind-high-mid";
        } else {
          icon = "wind-high";
        }

        return {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: [item.lon, item.lat],
          },
          properties: {
            rotate: rotate,
            spd: `${totWind.ws}${unit === "av" || unit === "imp" ? (unit === "imp" ? " mph" : " kt") : " kph"} | ${tmp.toLocaleString()}${unit === "met" || unit === "av" ? "\xB0C" : "\xB0F"}`,
            rot: rotate,
            img: icon,
          },
        };
      }),
    };
  }
  function BuildTurbGeo(turb) {
    return {
      type: "FeatureCollection",
      features: turb.map((item) => {
        let icon;
        if (item.severity === "Severe") {
          icon = "turb-hi";
        } else if (item.severity === "Moderate") {
          icon = "turb-mid";
        } else if (item.severity === "Light") {
          icon = "turb-lo";
        } else {
          icon = "turb-smooth";
        }

        return {
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: [item.lon, item.lat],
          },
          properties: {
            img: icon,
            vvel: item.vvel,
          },
        };
      }),
    };
  }

  async function GetWindsAloft(coordLst, alt, ft, id, start, end) {
    try {
      let windData;
      if (id !== currentFlightId.current) return;
      // console.log("hellowind");

      windData = await WindsAloft(coordLst, alt, start, end);
      if (id !== currentFlightId.current) return;

      storedWinds.current = [
        ...storedWinds.current.filter((item) => item.id !== id),
        { id: id, data: windData, alt: alt, ft: ft, time: Date.now() },
      ];
      setWinds({ data: windData, alt: alt, ft: ft });
    } catch {
      return null;
    }
  }

  async function GetTurbComp(coordLst, alt1, alt2, alt3, ft, id, start, end) {
    try {
      if (id !== currentFlightId.current) return;

      const processedCoords = PreProcessWaypoints(coordLst);

      const turbRaw = await TurbComponents(
        processedCoords.qry,
        alt1,
        alt2,
        alt3,
        start,
        end,
      );
      const turbFinal = ProcessTurbComp(
        coordLst,
        turbRaw,
        processedCoords.rt,
        alt1,
        alt2,
        alt3,
      );

      if (id !== currentFlightId.current) return;

      storedTurb.current = [
        ...storedTurb.current.filter((item) => item.id !== id),
        { id: id, data: turbFinal, alt: alt1, ft: ft, time: Date.now() },
      ];
      setTurbComp({ data: turbFinal, alt: alt1, ft: ft });
    } catch {
      return null;
    }
  }

  async function RetrivePirepAirspace() {
    if (flight && flight.lng && flight.lat && flight.alt) {
      const center = point([flight.lng, flight.lat]);
      const buffered = buffer(center, 200, { units: "nauticalmiles" });
      const [minLon, minLat, maxLon, maxLat] = bbox(buffered);
      const pirepData = await Pirep(minLat, minLon, maxLat, maxLon);

      setPireps(pirepData);
      try {
        const dataset = await loadUsBundledAirspace();
        const resolver = createAirspaceResolver({ data: dataset });

        const airsp = resolver.query({
          lat: flight.lat,
          lon: flight.lng,
          altitudeFt: flight.alt < 0 ? 0 : flight.alt * 3.28,
        });

        setAirspace(airsp);
      } catch {
        setAirspace(null);
      }
    }
  }

  function DrawPolygon(coords, i, color, type = "as", airspace = false) {
    map.current.addSource(`${type}${i}`, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: {
              type: "Polygon",
              coordinates: airspace
                ? coords
                : [coords.map((obj) => [+obj.lon, +obj.lat])],
            },
          },
        ],
      },
    });

    map.current.addLayer({
      id: `${type}${i}`,
      type: "fill",
      slot: "top",
      source: `${type}${i}`,
      layout: {},
      paint: {
        "fill-color": color,
        "fill-opacity": 0.5,
        "fill-emissive-strength": 1,
      },
    });
  }
  function FormatAlt(v) {
    return v && String(v).length > 0
      ? ConvertAlt(unit, +v > 1000 ? +v / 100 : +v).toLocaleString() +
          `${unit === "av" || unit === "imp" ? " ft" : " m"}`
      : "--";
  }
  function AddAsigMarker(coords, className, html) {
    const pin = document.createElement("div");
    pin.className = className;
    const popup = new mapboxgl.Popup({
      closeButton: false,
      closeOnMove: false,
    }).setHTML(html);
    const asMarker = new mapboxgl.Marker({ element: pin })
      .setLngLat(coords)
      .setPopup(popup)
      .addTo(map.current);
    aSigMarkers.current.push(asMarker);
  }

  useEffect(() => {
    if (map.current || !mapContainer.current) return;
    mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/standard-satellite",
      config: {
        basemap: {
          lightPreset: "dusk",
          showRoadLabels: false,
          showTransitLabels: false,
          colorAdminBoundaries: "#276ef5",
          showPointOfInterestLabels: false,
          showRoadsAndTransit: false,
        },
      },
      projection: "globe",
      center: [-165, 33],
      zoom: 1.4,
      attributionControl: true,
    });

    map.current.on("style.load", () => {
      map.current.setFog({
        color: "rgb(25, 37, 71)",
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
    if (!done) return;
    if (dayNight === "off") {
      if (map.current.getSource("daynight")) {
        map.current.setLayoutProperty("daynight", "visibility", "none");
      }
    } else if (dayNight === "on") {
      if (!map.current.getSource("daynight")) {
        const geoJSON = new GeoJSONTerminator();

        map.current.addLayer({
          id: "daynight",
          type: "fill",
          slot: "top",
          source: {
            type: "geojson",
            data: geoJSON,
          },
          layout: {},
          paint: {
            "fill-color": "#000",
            "fill-opacity": 0.5,
            "fill-emissive-strength": 1,
          },
        });

        return;
      }
      map.current.setLayoutProperty("daynight", "visibility", "visible");
    }
  }, [dayNight, done]);

  useEffect(() => {
    const interval = setInterval(() => {
      if ((Date.now() - lastWeatherRefresh.current) / 60000 >= 10) {
        isWeatherRefresh.current = true;
        setRefreshWeather(!refreshWeather);
        lastWeatherRefresh.current = Date.now();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!done) return;

    if (map.current.getLayer("radar") && !isWeatherRefresh.current) {
      const visibility = map.current.getLayoutProperty("radar", "visibility");

      map.current.setLayoutProperty(
        "radar",
        "visibility",
        visibility === "visible" || radar === "off" ? "none" : "visible",
      );
    } else {
      if (radar === "on") {
        if (map.current.getLayer("radar")) {
          map.current.removeLayer("radar");
          map.current.removeSource("radar");
        }
        map.current.addSource("radar", {
          type: "raster",
          tiles: [
            `https://maps.visualcrossing.com/VisualCrossingWebServices/rest/api/v1/map/tile/precipcomposite/{z}/{x}/{y}.webp?apikey=${process.env.NEXT_PUBLIC_VISUAL_CROSSING_KEY}&time=latest`,
          ],
          tileSize: 256,
          attribution:
            '<a href="https://www.visualcrossing.com/">&copy; Visual Crossing</a>',
        });

        map.current.addLayer({
          id: "radar",
          type: "raster",
          slot: "top",
          source: "radar",
          paint: {
            "raster-opacity": 0.6,
            "raster-emissive-strength": 1,
          },
        });
      }
    }
  }, [radar, refreshWeather, done]);

  useEffect(() => {
    if (flight) {
      RetrivePirepAirspace();
    }

    if (!aSig) {
      RetrieveAirSig();
    }
  }, [flight, airports]);

  useEffect(() => {
    if (!flight) return;

    currentFlightId.current = flight.flight_icao;
    setWinds({ data: null, alt: null });
    setTurbComp({ data: null, alt: null });

    let newWinds = [];
    let newTurb = [];
    let refresh = false;
    if (refreshTrackerInternal.current !== refreshTracker.current) {
      refresh = true;
      refreshTrackerInternal.current = refreshTracker.current;
    }

    if (storedWinds.current.length > 0) {
      newWinds = storedWinds.current.filter((item, i) => {
        if (refresh) {
          return (
            item.id === flight.flight_icao &&
            (Date.now() - item.time) / 60000 < 10
          );
        } else {
          return item.id === flight.flight_icao;
        }
      });
    }
    if (storedTurb.current.length > 0) {
      newTurb = storedTurb.current.filter((item, i) => {
        if (refresh) {
          return (
            item.id === flight.flight_icao &&
            (Date.now() - item.time) / 60000 < 10
          );
        } else {
          return item.id === flight.flight_icao;
        }
      });
    }
    if (!flight.lng || !flight.lat) {
      Notify("Position info unavailable", "err");
    }
    if (
      (newWinds.length === 0 || newTurb.length === 0) &&
      flight.alt &&
      flight.lng &&
      flight.lat
    ) {
      let windsAloftCoords = [];
      const originPoint = point([flight.lng, flight.lat]);
      const destPoint = point([
        airports.destination.latest.info.longitude,
        airports.destination.latest.info.latitude,
      ]);
      const line = greatCircle(originPoint, destPoint, {
        npoints: 160,
      });
      coordAll(line).forEach((coord) => {
        windsAloftCoords.push({
          lat: coord[1],
          lon: coord[0],
        });
      });

      const utcNow = DateTime.now().setZone("UTC");
      const startFormat = `${utcNow.toISODate()}T${String(utcNow.hour).padStart(
        2,
        "0",
      )}:00:00Z`;
      windStart.current = startFormat;
      const end = `${utcNow.plus({ hours: 1 }).toISODate()}T${String(
        utcNow.plus({ hours: 1 }).hour,
      ).padStart(2, "0")}:00:00Z`;

      const matchWindAlt = ConvertMb(flight.alt * 3.28);
      if (newWinds.length === 0) {
        GetWindsAloft(
          windsAloftCoords,
          matchWindAlt.mb,
          matchWindAlt.ft,
          flight.flight_icao,
          startFormat,
          end,
        );
      }
      if (newTurb.length === 0) {
        GetTurbComp(
          windsAloftCoords,
          matchWindAlt.mb,
          matchWindAlt.mbLow,
          matchWindAlt.mbHigh,
          matchWindAlt.ft,
          flight.flight_icao,
          startFormat,
          end,
        );
      }
    } else {
      setWinds(newWinds[0] ? newWinds[0] : { data: null, alt: null });
      setTurbComp(newTurb[0] ? newTurb[0] : { data: null, alt: null });
    }
  }, [flight]);

  useEffect(() => {
    storedWinds.current = [];
    storedTurb.current = [];
  }, [flightNo, route]);

  useEffect(() => {
    if ((!aSig && !airspace) || !done) return;

    if (aSigMarkers.current.length > 0) {
      for (let i = 0; i < aSigMarkers.current.length; i++) {
        if (map.current.getSource(`as${i}`)) {
          map.current.removeLayer(`as${i}`);
          map.current.removeSource(`as${i}`);
        }
      }
      aSigMarkers.current.forEach((mark, i) => {
        mark.remove();
      });

      aSigMarkers.current = [];
      sigCounter.current = 0;
    }
    if (airspMarkers.current.length > 0) {
      for (let i = 0; i < airspMarkers.current.length; i++) {
        if (map.current.getSource(`air${i}`)) {
          map.current.removeLayer(`air${i}`);
          map.current.removeSource(`air${i}`);
        }
      }
      airspMarkers.current.forEach((mark, i) => {
        mark.remove();
      });
      airspMarkers.current = [];
    }

    if (aSig) {
      const dSig = aSig.dSig;
      const iSig = aSig.iSig;
      const gAir = aSig.gAir;
      const air = aSig.air;

      if (advType === "s") {
        const sigAll = [...iSig, ...dSig];

        if (sigAll.length > 0) {
          sigAll.forEach((item, i) => {
            if (item.coords) {
              if (item.coords && Array.isArray(item.coords[0])) {
                item.coords.forEach((coords, i) => {
                  DrawPolygon(coords, sigCounter.current, "red");
                  sigCounter.current += 1;
                });
              } else {
                DrawPolygon(item.coords, sigCounter.current, "red");
                sigCounter.current += 1;
              }

              const pin = document.createElement("div");
              pin.className = "asig";

              const aSigPopup = new mapboxgl.Popup({
                closeButton: false,
                closeOnMove: false,
              }).setHTML(
                `<div class='adv-label'>
        <p>${item.hazard}</p>
         ${
           item.base
             ? `<p>BASE: ${FormatAlt(item.base)}</p>
        <p>TOP: ${FormatAlt(item.top)}</p>`
             : ""
         }

         ${
           !item.base
             ? `<p>LO ALT BASE: ${FormatAlt(item.altitudeLow1)}</p>
        <p>LO ALT TOP: ${FormatAlt(item.altitudeLow2)}</p>`
             : ""
         }
         ${
           !item.base
             ? `<p>HI ALT BASE: ${FormatAlt(item.altitudeHi1)}</p>
        <p>HI ALT TOP: ${FormatAlt(item.altitudeHi2)}</p>`
             : ""
         }
        <p>${DateTime.fromSeconds(item.validTimeFrom, { zone: "UTC" }).toFormat(
          "HH:mm'Z'",
        )} - ${DateTime.fromSeconds(item.validTimeTo, { zone: "UTC" }).toFormat(
          "HH:mm'Z'",
        )}</p>
        </div>`,
              );

              if (Array.isArray(item.coords[0])) {
                item.coords.forEach((coords, i) => {
                  const asMarker = new mapboxgl.Marker({ element: pin })
                    .setLngLat(coords.map((obj) => [+obj.lon, +obj.lat])[0])
                    .setPopup(aSigPopup)
                    .addTo(map.current);
                  aSigMarkers.current.push(asMarker);
                });
              } else {
                const asMarker = new mapboxgl.Marker({ element: pin })
                  .setLngLat(item.coords.map((obj) => [+obj.lon, +obj.lat])[0])
                  .setPopup(aSigPopup)
                  .addTo(map.current);

                aSigMarkers.current.push(asMarker);
              }
            }
          });
        }
      }

      if (advType === "t") {
        const turbGAir = gAir.filter((item, i) => {
          return (
            item.product === "TANGO" &&
            (item.expireTime ? item.expireTime >= Date.now() / 1000 : true)
          );
        });
        const turbAir = air.filter((item, i) => {
          return (
            item.product === "TANGO" &&
            (item.expireTime ? item.expireTime >= Date.now() / 1000 : true)
          );
        });
        let turbPirep;
        if (pirep && pirep.length > 0) {
          turbPirep = pirep.filter((item, i) => {
            return (
              item.tbType1 ||
              item.tbInt1 ||
              item.tbFreq1 ||
              item.tbType2 ||
              item.tbInt2 ||
              item.tbFreq2
            );
          });
        }

        const turbAll = [...turbAir, ...turbGAir];

        if (turbPirep && turbPirep.length > 0) {
          turbPirep.forEach((item, i) => {
            const pin = document.createElement("div");

            if (
              item.tbInt1 === "LGT" ||
              item.tbInt2 === "LGT" ||
              item.tbInt1 === "NEG" ||
              item.tbInt2 === "NEG"
            ) {
              pin.className = "pirep-lgt";
            } else if (
              item.tbInt1.includes("MOD") ||
              item.tbInt2.includes("MOD")
            ) {
              pin.className = "pirep-mod";
            } else if (
              item.tbInt1.includes("SEV") ||
              item.tbInt2.includes("SEV") ||
              item.tbInt1.includes("EX") ||
              item.tbInt2.includes("EX")
            ) {
              pin.className = "pirep-sev";
            } else {
              pin.className = "pirep-mod";
            }

            const aSigPopup = new mapboxgl.Popup({
              closeButton: false,
              closeOnMove: false,
            }).setHTML(
              `<div class='adv-label'>
            <p>PIREP</p>
        <p>${item.tbFreq1 ? item.tbFreq1 : ""}${item.tbInt1 ? " " + (item.tbInt1 === "NEG" ? "NO" : item.tbInt1) : ""}${item.tbType1 ? " " + item.tbType1 : " TURB"}</p>
        <p>${item.tbFreq2 ? item.tbFreq2 : ""}${item.tbInt2 ? " " + (item.tbInt2 === "NEG" ? "NO" : item.tbInt2) : ""}${item.tbFreq2 && item.tbInt2 ? (item.tbType2 ? " " + item.tbType2 : " TURB") : ""}</p>
          <p>A/C: ${item.acType ? item.acType : "--"}</p>
        <p>ALT: ${FormatAlt(item.fltLvl)}</p>
       
             
        <p>${FormatTimeDiff(Date.now() / 1000 - item.obsTime).time} ago</p>
        </div>`,
            );

            const asMarker = new mapboxgl.Marker({ element: pin })
              .setLngLat([item.lon, item.lat])
              .setPopup(aSigPopup)
              .addTo(map.current);

            aSigMarkers.current.push(asMarker);
          });
        }
        if (turbAll.length > 0) {
          turbAll.forEach((item, i) => {
            if (item.coords) {
              DrawPolygon(item.coords, i, "yellow");
              AddAsigMarker(
                item.coords.map((obj) => [+obj.lon, +obj.lat])[0],
                "asig",
                `<div class='adv-label'>
        <p>${item.hazard.includes("TURB") ? (item.severity ? item.severity : "") : item.hazard}${item.hazard.includes("TURB") ? " TURB" : ""}</p>
          ${
            !item.level
              ? `<p>BASE: ${FormatAlt(item.base)}</p>
        <p>TOP: ${FormatAlt(item.top)}</p>`
              : ConvertAlt(
                  unit,
                  item.level !== "SFC" ? +item.level : null,
                ).toLocaleString() +
                `${unit === "av" || unit === "imp" ? " ft" : " m"}`
          }
        <p>${DateTime.fromSeconds(item.issueTime, { zone: "UTC" }).toFormat("HH:mm'Z'")} - ${DateTime.fromSeconds(item.expireTime, { zone: "UTC" }).toFormat("HH:mm'Z'")}</p>
        </div>`,
              );
            }
          });
        }
      }

      if (advType === "v" || advType === "i") {
        const gAirFilter = gAir.filter((item, i) => {
          return advType === "v"
            ? item.product === "SIERRA" &&
                (item.expireTime ? item.expireTime >= Date.now() / 1000 : true)
            : item.product === "ZULU" &&
                (item.expireTime ? item.expireTime >= Date.now() / 1000 : true);
        });
        const airFilter = air.filter((item, i) => {
          return advType === "v"
            ? item.product === "SIERRA" &&
                (item.expireTime ? item.expireTime >= Date.now() / 1000 : true)
            : item.product === "ZULU" &&
                (item.expireTime ? item.expireTime >= Date.now() / 1000 : true);
        });
        const vAll = [...airFilter, ...gAirFilter];

        let relevantPireps;
        if (pirep && pirep.length > 0) {
          relevantPireps =
            advType === "v"
              ? pirep.filter((item, i) => {
                  return item.visib || item.clouds || item.wxString;
                })
              : pirep.filter((item, i) => {
                  return (
                    item.icgInt1 ||
                    item.icgType1 ||
                    item.icgInt2 ||
                    item.icgType2
                  );
                });
        }
        if (advType === "i") {
          if (relevantPireps && relevantPireps.length > 0) {
            relevantPireps.forEach((item, i) => {
              let className;

              if (
                item.icgInt1 === "LGT" ||
                item.icgInt2 === "LGT" ||
                item.icgInt1 === "NEG" ||
                item.icgInt2 === "NEG"
              ) {
                className = "pirep-lgt";
              } else if (
                item.icgInt1.includes("MOD") ||
                item.icgInt2.includes("MOD")
              ) {
                className = "pirep-mod";
              } else if (
                item.icgInt1.includes("SEV") ||
                item.icgInt2.includes("SEV") ||
                item.icgInt1.includes("EX") ||
                item.icgInt2.includes("EX")
              ) {
                className = "pirep-sev";
              } else {
                className = "pirep-mod";
              }
              AddAsigMarker(
                [item.lon, item.lat],
                className,
                `<div class='adv-label'>
            <p>PIREP</p>
        <p>${item.icgInt1 ? (item.icgInt1 === "NEG" ? "NO" : item.icgInt1) : ""}${item.icgType1 ? " " + item.icgType1 : " ICE"}</p>
        <p>${item.icgInt2 ? (item.icgInt2 === "NEG" ? "NO" : item.icgInt2) : ""}${item.icgType2 && item.Int2 ? (item.icgType2 ? " " + item.icgType2 : " ICE") : ""}</p>
          <p>A/C: ${item.acType ? item.acType : "--"}</p>
        <p>ALT: ${FormatAlt(item.fltLvl)}</p>
       
             
        <p>${FormatTimeDiff(Date.now() / 1000 - item.obsTime).time} ago</p>
        </div>`,
              );
            });
          }
        }

        if (advType === "v") {
          if (relevantPireps && relevantPireps.length > 0) {
            relevantPireps.forEach((item, i) => {
              const className = "pirep-mod";
              AddAsigMarker(
                [item.lon, item.lat],
                className,
                `<div class='adv-label'>
            <p>PIREP</p>
       
        ${
          item.clouds && item.clouds.length > 0
            ? `${item.clouds.map((item, i) => {
                return `<p>${item.cover} @ ${FormatAlt(item.base)}</p>`;
              })}`
            : ""
        }

        <p>VIS: ${item.visib ? item.visib : "--"}</p>
        <p>WX: ${item.wxString ? item.wxString : "--"}</p>

          <p>A/C: ${item.acType ? item.acType : "--"}</p>
        <p>ALT: ${FormatAlt(item.fltLvl)}</p>
       
             
        <p>${FormatTimeDiff(Date.now() / 1000 - item.obsTime).time} ago</p>
        </div>`,
              );
            });
          }
        }

        if (vAll.length > 0) {
          vAll.forEach((item, i) => {
            if (item.coords) {
              DrawPolygon(
                item.coords,
                i,
                advType === "v" ? "pink" : "lightblue",
              );

              const className = "asig";
              AddAsigMarker(
                item.coords.map((obj) => [+obj.lon, +obj.lat])[0],
                className,
                `<div class='adv-label'>
        <p>${item.hazard}</p>
        ${
          !item.level
            ? `<p>BASE: ${FormatAlt(item.base)}</p>
        <p>TOP: ${FormatAlt(item.top)}</p>`
            : ConvertAlt(
                unit,
                item.level !== "SFC" ? +item.level : null,
              ).toLocaleString() +
              `${unit === "av" || unit === "imp" ? " ft" : " m"}`
        }
        <p>${DateTime.fromSeconds(item.issueTime, { zone: "UTC" }).toFormat("HH:mm'Z'")} - ${DateTime.fromSeconds(item.expireTime, { zone: "UTC" }).toFormat("HH:mm'Z'")}</p>
        </div>`,
              );
            }
          });
        }
      }
    }
    if (["a", "b", "c", "d", "e", "o", "art"].includes(advType)) {
      if (!airspace || airspace.length === 0) return;

      const airspaceFiltered = airspace.filter((item, i) => {
        let type = "other";
        if (advType === "art") {
          type = "ARTCC";
        } else if (advType === "a") {
          type = "ALL";
        } else if (advType === "b") {
          type = "CLASS_B";
        } else if (advType === "c") {
          type = "CLASS_C";
        } else if (advType === "d") {
          type = "CLASS_D";
        } else if (advType === "e") {
          type = "CLASS_E";
        }

        try {
          if (
            flight.alt * 100 <=
              (item.ceiling.valueFt > 60000 ? 17999 : item.ceiling.valueFt) &&
            flight.alt * 100 >= item.floor.valueFt &&
            (type !== "ALL"
              ? type !== "other"
                ? item.type.includes(type)
                : !item.type.includes("CLASS_A") &&
                  !item.type.includes("CLASS_B") &&
                  !item.type.includes("CLASS_C") &&
                  !item.type.includes("CLASS_D") &&
                  !item.type.includes("CLASS_E") &&
                  !item.type.includes("ARTCC")
              : true)
          ) {
            return true;
          }
        } catch {
          return true;
        }
      });

      airspaceFiltered.forEach((item, i) => {
        let color = "yellow";
        if (item.type.includes("CLASS_B")) {
          color = "blue";
        } else if (item.type.includes("CLASS_C")) {
          color = "purple";
        } else if (item.type.includes("CLASS_D")) {
          color = "lightskyblue";
        } else if (item.type.includes("CLASS_E")) {
          color = "magenta";
        }

        DrawPolygon(item.boundary.coordinates, i, color, "air", true);

        const pin = document.createElement("div");
        pin.className = "asig";

        const airspPopup = new mapboxgl.Popup({
          closeButton: false,
          closeOnMove: false,
        }).setHTML(
          `<div class='adv-label'>
            <p>${item.name}${item.type === "ARTCC" ? " " + item.type : ""}</p>
        <p>BASE: ${
          item.floor
            ? item.floor.reference === "SFC"
              ? "SFC"
              : ConvertAlt(
                  unit,
                  item.floor.valueFt > 60000 ? 17999 : item.floor.valueFt,
                  "airsp",
                ).toLocaleString() +
                `${unit === "av" || unit === "imp" ? " ft" : " m"}`
            : ""
        }${item.floor.reference === "SFC" ? "" : " " + item.floor.reference}</p>
        <p>CEIL: ${
          item.ceiling
            ? item.ceiling.reference === "SFC"
              ? "SFC"
              : ConvertAlt(
                  unit,
                  item.ceiling.valueFt > 60000 ? 17999 : item.ceiling.valueFt,
                  "airsp",
                ).toLocaleString() +
                `${unit === "av" || unit === "imp" ? " ft" : " m"}${item.ceiling.reference === "SFC" ? "" : " " + item.ceiling.reference}`
            : ""
        }</p>      
        </div>`,
        );

        const airspMarker = new mapboxgl.Marker({ element: pin })
          .setLngLat(item.boundary.coordinates[0][0])
          .setPopup(airspPopup)
          .addTo(map.current);

        airspMarkers.current.push(airspMarker);
      });
    }
  }, [advType, done, pirep, airspace, aSig, unit]);

  useEffect(() => {
    markers.current.forEach((mark) => {
      if (!mark) return;
      mark.remove();
    });
    markers.current = [];

    if (map.current.getSource("route1")) {
      map.current.removeLayer("route1");
      map.current.removeSource("route1");
    }
    if (map.current.getSource("route2")) {
      map.current.removeLayer("route2");
      map.current.removeSource("route2");
    }

    if (!flight || !airports) return;

    const depCoords = {
      lon: airports.origin.latest.info.longitude,
      lat: airports.origin.latest.info.latitude,
    };
    const arrCoords = {
      lon: airports.destination.latest.info.longitude,
      lat: airports.destination.latest.info.latitude,
    };

    let planeCoords;

    if (flight.lat && flight.lng) {
      planeCoords = {
        lon: flight.lng,
        lat: flight.lat,
      };
    }

    const depPin = document.createElement("div");
    depPin.className = "dep-pin";

    const arrPin = document.createElement("div");
    arrPin.className = "arr-pin";

    const planePin = document.createElement("div");
    planePin.className = `${AircraftType(flight.aircraft_icao || "N/A")}-pin`;

    const popupDep = new mapboxgl.Popup({
      closeButton: false,
      closeOnMove: false,
      closeOnClick: false,

      offset: 10,
    }).setHTML(
      `<div className="mapboxgl-popup-content mapboxgl-popup-tip">${flight.dep_city} (${flight.dep_iata ? flight.dep_iata : flight.dep_icao})</div>`,
    );
    const popupArr = new mapboxgl.Popup({
      closeButton: false,
      closeOnMove: false,
      closeOnClick: false,
      offset: 10,
    }).setHTML(
      `<div className="mapboxgl-popup-content mapboxgl-popup-tip">${flight.arr_city} (${flight.arr_iata ? flight.arr_iata : flight.arr_icao})</div>`,
    );
    let popupAir, airMarker;
    if (flight.lat && flight.lng) {
      popupAir = new mapboxgl.Popup({
        closeButton: false,
        closeOnMove: false,
        closeOnClick: false,
        offset: 28,
      }).setHTML(
        `<div className="airport-label mapboxgl-popup-content mapboxgl-popup-tip">
        <p>${flight.flight_icao ? flight.flight_icao : "--"}</p>
        <p>${flight.aircraft_icao ? flight.aircraft_icao : "--"}</p>
        <div class="altitude">
        <p>ALT: ${ConvertAlt(unit, flight.alt * 3.28, "alt").toLocaleString()}${unit === "av" || unit === "imp" ? "ft" : "m"}</p>
       
       
        </div> 
        <p>SPD: ${ConvertSpeed(unit, flight.speed * 0.54)}${unit === "av" || unit === "imp" ? (unit === "imp" ? "mph" : "kt") : "kph"}</p>  <p>HDG: ${Math.round(
          flight.dir,
        )}\xB0</p></div>`,
      );

      airMarker = new mapboxgl.Marker({ element: planePin })
        .setLngLat([
          planeCoords ? planeCoords.lon : depCoords.lon,
          planeCoords ? planeCoords.lat : depCoords.lat,
        ])
        .setRotation(flight.dir)
        .setRotationAlignment("map")
        .setPopup(popupAir)
        .addTo(map.current)
        .togglePopup();
    }

    const depMarker = new mapboxgl.Marker({ element: depPin })
      .setLngLat([depCoords.lon, depCoords.lat])
      .setPopup(popupDep)
      .addTo(map.current)
      .togglePopup();

    const arrMarker = new mapboxgl.Marker({ element: arrPin })
      .setLngLat([arrCoords.lon, arrCoords.lat])
      .setPopup(popupArr)
      .addTo(map.current)
      .togglePopup();

    if (done) {
      const planePoint = point([
        planeCoords ? planeCoords.lon : depCoords.lon,
        planeCoords ? planeCoords.lat : depCoords.lat,
      ]);
      const point1 = point([depCoords.lon, depCoords.lat]);
      const line1 = greatCircle(point1, planePoint, {
        npoints: 200,
      });

      const point2 = point([arrCoords.lon, arrCoords.lat]);
      const line2 = greatCircle(planePoint, point2, {
        npoints: 200,
      });

      map.current.addSource("route1", {
        type: "geojson",
        data: line1,
      });
      map.current.addLayer({
        id: "route1",
        type: "line",
        slot: "top",
        source: "route1",
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "green",
          "line-width": 3,
          "line-emissive-strength": 1,
        },
      });

      map.current.addSource("route2", {
        type: "geojson",
        data: line2,
      });
      map.current.addLayer({
        id: "route2",
        type: "line",
        slot: "top",
        source: "route2",
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "rgb(191, 191, 246)",
          "line-width": 3,
          "line-dasharray": [3, 2],
          "line-emissive-strength": 1,
        },
      });
    }

    if (lastFlightId.current !== flight.flight_icao) {
      map.current.flyTo({
        center: [
          planeCoords ? planeCoords.lon : depCoords.lon,
          planeCoords ? planeCoords.lat : depCoords.lat,
        ],
        speed: 0.7,
        zoom: 1.6,
      });
      lastFlightId.current = flight.flight_icao;
    }

    markers.current = [...markers.current, depMarker, airMarker, arrMarker];
  }, [airports, flight, done, unit]);

  useEffect(() => {
    if (showWind === "off" || !winds.data) {
      if (done && map.current.getSource("winds")) {
        map.current.removeLayer("winds");
        map.current.removeSource("winds");
      }
      return;
    }

    const altitude = winds.alt;
    if (map.current.getSource("winds") && showWind === "on") {
      map.current
        .getSource("winds")
        .setData(BuildWindGeo(filteredWinds, altitude));
    } else {
      async function AddWindArrows() {
        await Promise.all(
          [
            "wind-low",
            "wind-low-mid",
            "wind-mid",
            "wind-high-mid",
            "wind-high",
          ].map(
            (item) =>
              new Promise((resolve) => {
                if (map.current.hasImage(item)) {
                  resolve();
                  return;
                }
                map.current.loadImage(`/${item}.png`, (error, image) => {
                  if (!error && image && !map.current.hasImage(item)) {
                    map.current.addImage(item, image);
                  }
                  resolve();
                });
              }),
          ),
        );
        map.current.addSource("winds", {
          type: "geojson",
          data: BuildWindGeo(winds.data, altitude),
        });
        map.current.addLayer(
          {
            id: "winds",
            type: "symbol",
            slot: "top",
            source: "winds",
            layout: {
              "icon-image": ["get", "img"],
              "icon-rotate": ["get", "rot"],
              "icon-size": 0.3,
              "text-field": ["get", "spd"],
              "text-offset": [0, 1.25],
              "text-anchor": "top",
              "icon-allow-overlap": true,
              "symbol-z-order": "source",
            },
            paint: {
              "text-color": "lightskyblue",
              "icon-emissive-strength": 1,
              "text-emissive-strength": 1,
            },
          },
          map.current.getLayer("turb") ? "turb" : undefined,
        );
      }
      AddWindArrows();
    }
  }, [winds, showWind, unit, done]);

  useEffect(() => {
    if (turb === "off" || !turbComp.data) {
      if (done && map.current.getSource("turb")) {
        map.current.removeLayer("turb");
        map.current.removeSource("turb");
      }
      return;
    }

    if (map.current.getSource("turb") && turb === "on") {
      map.current.getSource("turb").setData(BuildTurbGeo(turbComp.data));
    } else {
      async function AddTurbDots() {
        await Promise.all(
          ["turb-smooth", "turb-lo", "turb-mid", "turb-hi"].map(
            (item) =>
              new Promise((resolve) => {
                if (map.current.hasImage(item)) {
                  resolve();
                  return;
                }
                map.current.loadImage(`/${item}.png`, (error, image) => {
                  if (!error && image && !map.current.hasImage(item)) {
                    map.current.addImage(item, image);
                  }
                  resolve();
                });
              }),
          ),
        );
        map.current.addSource("turb", {
          type: "geojson",
          data: BuildTurbGeo(turbComp.data),
        });
        map.current.addLayer({
          id: "turb",
          type: "symbol",
          slot: "top",
          source: "turb",
          layout: {
            "icon-image": ["get", "img"],
            "icon-size": 0.02,
            "icon-allow-overlap": true,
            "symbol-z-order": "source",
          },
        });
      }
      AddTurbDots();
    }
  }, [turbComp, turb, done]);

  return (
    <>
      <div
        id="map-container"
        ref={mapContainer}
        className="rounded-lg w-[98vw] h-[75vh] min-[768px]:h-[53vh] min-[1000px]:h-[45vh] lmd:w-[58vw]! lmd:h-[80vh]!"
      />

      <div className="flex flex-col gap-2 items-start absolute top-1 left-1">
        <div
          className=" flex gap-2 items-center"
          onClick={() => setExpand(!expand)}
        >
          <IoIosArrowForward
            className={`${expand ? "rotate-90" : ""} text-[15px] font-bold`}
          />
          <h3 className={`text-lg text-blue-300 font-bold`}>Options</h3>
          {winds.data && winds.data.length > 0 && showWind === "on" ? (
            <p className="text-md text-blue-300 font-semibold">
              WIND @{" "}
              {`${winds.alt} (${ConvertAlt(unit, winds.ft, "winds").toLocaleString()}${unit === "av" || unit === "imp" ? " ft" : " m"})`}
            </p>
          ) : (
            <></>
          )}
          {turbComp.data && turbComp.data.length > 0 && turb === "on" ? (
            <p className="text-md text-blue-300 font-semibold">
              TURB @{" "}
              {`${turbComp.alt} (${ConvertAlt(unit, turbComp.ft, "winds").toLocaleString()}${unit === "av" || unit === "imp" ? " ft" : " m"})`}
            </p>
          ) : (
            <></>
          )}
        </div>

        <div className={`${expand ? "" : "hidden"} flex flex-col gap-2`}>
          <div
            onClick={() => {
              radar === "on" ? setRadar("off") : setRadar("on");
              isWeatherRefresh.current = false;
            }}
            className={`h-6 grid items-center justify-items-center ${
              radar === "on" ? "bg-fuchsia-300" : "bg-slate-400"
            } text-slate-900 font-semibold rounded-lg hover:cursor-pointer px-2 text-sm`}
          >
            RADAR
          </div>
          <div
            onClick={() => {
              turb === "on" ? setTurb("off") : setTurb("on");
              isWeatherRefresh.current = false;
            }}
            className={`h-6 grid items-center justify-items-center ${
              turb === "on" ? "bg-fuchsia-300" : "bg-slate-400"
            } text-slate-900 font-semibold rounded-lg hover:cursor-pointer px-2 text-sm`}
          >
            EN-RTE TURB
          </div>

          {winds.data && winds.data.length > 0 ? (
            <div
              onClick={() =>
                showWind === "on" ? setShowWind("off") : setShowWind("on")
              }
              className={`h-6 grid items-center justify-items-center ${
                showWind === "on" ? "bg-blue-300" : "bg-slate-400"
              } text-slate-900 font-semibold rounded-lg hover:cursor-pointer px-2 text-sm`}
            >
              WINDS ALOFT
            </div>
          ) : (
            <></>
          )}
          {aSig || airspace ? (
            <select
              onChange={(e) => setAdvType(e.target.value)}
              className={`h-6 bg-orange-300 text-center text-slate-900 font-semibold rounded-lg hover:cursor-pointer px-2 text-sm`}
            >
              <option value={null}>ADVISORY</option>
              <optgroup label="Weather">
                <option value={"s"}>SIG WX</option>
                <option value={"t"}>TURB</option>
                <option value={"v"}>VIS</option>
                <option value={"i"}>ICE</option>
              </optgroup>
              <optgroup label="Airspace (US)">
                <option value={"a"}>ALL</option>
                <option value={"art"}>ARTCC</option>
                <option value={"b"}>CLASS B</option>
                <option value={"c"}>CLASS C</option>
                <option value={"d"}>CLASS D</option>
                <option value={"e"}>CLASS E</option>
                <option value={"o"}>OTHER</option>
              </optgroup>
            </select>
          ) : (
            <></>
          )}

          <div
            onClick={() =>
              dayNight === "on" ? setDayNight("off") : setDayNight("on")
            }
            className={`h-6 grid items-center justify-items-center ${
              dayNight === "on" ? "bg-indigo-300" : "bg-slate-400"
            } text-slate-900 font-semibold rounded-lg hover:cursor-pointer px-2 text-sm`}
          >
            DAY | NIGHT
          </div>
        </div>
      </div>
    </>
  );
});
