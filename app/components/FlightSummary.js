"use client";
import { useEffect, useRef, useState } from "react";
import { ConvertWeather } from "../utils/ConvertWeather";
import { StatusOrProgress } from "../utils/FlightFunctions";
import { GetAirlineLogo } from "../utils/Database";
import { Notify } from "../utils/Toast";
import { ConvertTemp, ConvertDist } from "../utils/UnitConversion";
import { point } from "@turf/helpers";
import distance from "@turf/distance";

export default function FlightSummary({ data, weather, tz, unit }) {
  const pathRef = useRef(null);
  const [pathLength, setPathLength] = useState(0);
  const [symbols, setSymbols] = useState();
  const [progress, setProgress] = useState({ total: "--", rem: "--", pct: 0 });
  const [airline, setAirline] = useState({ name: "--", logo: null });
  const [dist, setDist] = useState("--");
  const storedAirlines = useRef({});

  useEffect(() => {
    if (pathRef.current) {
      setPathLength(pathRef.current.getTotalLength());
    }
    if (!data || !weather || !tz) return;

    if (!Object.keys(storedAirlines.current).includes(data.airline_iata)) {
      async function RetrieveAirlineLogo() {
        try {
          const airlineInfo = await GetAirlineLogo(data.airline_iata);
          setAirline({
            logo: airlineInfo.length > 0 ? airlineInfo[0].logo : null,
            name: airlineInfo.length > 0 ? airlineInfo[0].name : "--",
          });

          storedAirlines.current[data.airline_iata] = {
            logo: airlineInfo.length > 0 ? airlineInfo[0].logo : null,
            name: airlineInfo.length > 0 ? airlineInfo[0].name : "--",
          };
        } catch {
          Notify("No Airline Found", "err");
          setAirline({
            logo: null,
            name: "--",
          });
        }
      }
      RetrieveAirlineLogo();
    } else {
      setAirline(storedAirlines.current[data.airline_iata]);
    }
    const depSymbol = ConvertWeather(
      weather.origin.latest.clouds,
      weather.origin.latest.wx_codes,
      weather.origin.latest,
      tz.origin,
    ).symbol;
    const arrSymbol = ConvertWeather(
      weather.destination.latest.clouds,
      weather.destination.latest.wx_codes,
      weather.destination.latest,
      tz.destination,
    ).symbol;
    setSymbols({ origin: depSymbol, destination: arrSymbol });

    const progData = StatusOrProgress(
      data,
      tz.origin,
      tz.destination,
      "progress",
    );
    setProgress({
      total: progData.total,
      rem: progData.remaining,
      pct: progData.pct,
      status: progData.status,
    });
    const origin = point([
      weather.origin.latest.info.longitude,
      weather.origin.latest.info.latitude,
    ]);
    const destination = point([
      weather.destination.latest.info.longitude,
      weather.destination.latest.info.latitude,
    ]);

    setDist(distance(origin, destination, { units: "miles" }));
  }, [data, weather, tz]);

  if (data && (weather ? weather.origin || weather.destination : false)) {
    return (
      <section
        className={`relative flex flex-col items-center justify-center h-[23vh] min-[768px]:h-[20vh] min-[1000px]:h-[28vh] lmd:h-[25vh]! min-[768px]:w-[51vw] min-[1000px]:w-[38vw] lmd:w-full! bg-linear-to-br from-slate-950 to-blue-950 rounded-xl p-2 border-2 border-solid border-blue-900 text-slate-300`}
      >
        <p className={`absolute top-1 left-1 text-blue-300 text-sm md:text-lg`}>
          {airline.name}
        </p>
        <p className="absolute bottom-1 left-1 text-blue-300">{`Distance: ${dist ? ConvertDist(unit, dist).toLocaleString() : "--"}${unit === "av" || unit === "imp" ? (unit === "imp" ? "mi" : "nm") : "km"}`}</p>
        <p className="absolute bottom-1 right-1 text-blue-300">
          {progress.status
            ? `${progress.status} ${progress.rem}`
            : `Arriving in ${progress.rem}`}
        </p>
        {airline.logo ? (
          <img
            src={`${airline.logo}`}
            alt="Logo"
            className="rounded-tr-lg rounded-bl-lg absolute top-1 right-1 w-[36px] h-[36px] md:w-[41px] md:h-[41px]"
          />
        ) : (
          <></>
        )}

        <div className="mt-6">
          <div className="w-[335px] flex justify-between -ml-4 -mb-14">
            <div className="inline-flex items-top">
              {symbols ? symbols.origin : <></>}
              <p className="text-[18px] font-semibold text-blue-300">{`${ConvertTemp(unit, weather.origin.latest.temperature.value)}\xB0${unit === "met" || unit === "av" ? weather.origin.latest.units.temperature : "F"}`}</p>
            </div>
            <div className="inline-flex items-top -mr-[6px] md:-mr-[11px]">
              {symbols ? symbols.destination : <></>}
              <p className="text-[18px] font-semibold -mr-[13px] text-blue-300">{`${ConvertTemp(unit, weather.destination.latest.temperature.value)}\xB0${unit === "met" || unit === "av" ? weather.destination.latest.units.temperature : "F"}`}</p>
            </div>{" "}
          </div>

          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-[320px] h-[70px]"
            preserveAspectRatio="none"
          >
            <path
              ref={pathRef}
              d={"M10 60 Q150 3 290 60"}
              fill="none"
              stroke={"oklch(92.9% 0.013 255.508)"}
              strokeWidth="3"
              strokeDasharray="16 5"
              strokeLinecap="round"
            />
            <path
              d={"M10 60 Q150 3 290 60"}
              fill="none"
              stroke={"oklch(84.5% 0.143 164.978)"}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={pathLength}
              strokeDashoffset={
                progress.pct
                  ? pathLength - (pathLength * progress.pct) / 100
                  : pathLength
              }
            />
            <circle cx={10} cy={60} r={7} fill={"oklch(70.7% 0.165 254.624)"} />
            <circle cx={290} cy={60} r={7} fill={"oklch(79.5% 0.184 86.047)"} />
          </svg>

          <div className={`w-[320px] flex justify-between `}>
            <div className="grid justify-items-start">
              <p className="text-3xl">
                {data.dep_iata ? data.dep_iata : data.dep_icao}
              </p>
            </div>
            <div className="grid justify-items-center h-[25px] -mt-6 text-blue-300">
              <p>Flight Duration</p>
              <p className="text-[27px]">{progress.total}</p>
            </div>
            <div className="grid justify-items-end">
              <p className="mr-4 text-3xl">
                {data.arr_iata ? data.arr_iata : data.arr_icao}
              </p>
            </div>{" "}
          </div>
        </div>
      </section>
    );
  } else {
    return <></>;
  }
}
