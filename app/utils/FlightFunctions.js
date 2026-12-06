import { DateTime } from "luxon";
import { getSunrise, getSunset } from "sunrise-sunset-js";

function TimeType(time, estTime, schTime) {
  let final, finalText;
  if (time) {
    final = time;
    finalText = "act";
  } else {
    final = estTime ? estTime : schTime;
    finalText = estTime ? "est" : "sch";
  }
  return {
    finalTime: String(final).replace(" ", "T") + ":00Z",
    finalText: finalText,
  };
}

function DayStatus(time, lat, lon, tz) {
  let status;

  try {
    let sunrise = getSunrise(lat, lon);
    let sunset = getSunset(lat, lon);

    sunrise = DateTime.fromJSDate(sunrise, { zone: tz });
    sunset = DateTime.fromJSDate(sunset, { zone: tz });

    sunrise = `${String(sunrise.hour).padStart(2, "0")}:${String(
      sunrise.minute,
    ).padStart(2, "0")}`;
    sunset = `${String(sunset.hour).padStart(2, "0")}:${String(
      sunset.minute,
    ).padStart(2, "0")}`;

    status = "night";
    if (time > sunrise && time < sunset) {
      status = "day";
    }
  } catch {
    status = null;
  }

  return status;
}

export function FormatTimeDiff(seconds) {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) {
    return {
      time: "---m",
      sign: "",
    };
  }

  if (seconds > 3600 || seconds < -3600) {
    const hours = Math.trunc(seconds / 3600);
    const remainder = Math.trunc((seconds - hours * 3600) / 60);

    return {
      time: `${hours}h ${Math.abs(remainder)}m`,
      sign: seconds > 0 ? "+" : "",
    };
  } else {
    const mins = Math.trunc(seconds / 60);
    return {
      time: `${mins}m`,
      sign: seconds > 0 ? "+" : "",
    };
  }
}

function StatusColor(time, schTime) {
  let color = "bg-slate-400";
  if (
    time.toSeconds() - DateTime.fromISO(schTime, { zone: "UTC" }).toSeconds() <=
    60
  ) {
    color = "bg-green-400";
  } else if (
    time.toSeconds() - DateTime.fromISO(schTime, { zone: "UTC" }).toSeconds() >
    60
  ) {
    color = "bg-orange-400";
  }

  return {
    color: color,
    var: FormatTimeDiff(
      time.toSeconds() - DateTime.fromISO(schTime, { zone: "UTC" }).toSeconds(),
    ),
  };
}

export function StatusOrProgress(
  flight,
  ogTz,
  dstTz,
  type,
  oLat = null,
  oLon = null,
  dLat = null,
  dLon = null,
  timeSet,
  dateSet,
) {
  let out,
    outText,
    outFormat,
    inTime,
    inFormat,
    inText,
    outColor,
    inColor,
    outVar,
    inVar;

  const outData = TimeType(
    flight.dep_actual_utc,
    flight.dep_estimated_utc,
    flight.dep_time_utc,
  );
  out = outData.finalTime;
  outText = outData.finalText;

  const inData = TimeType(
    flight.arr_actual_utc,
    flight.arr_estimated_utc,
    flight.arr_time_utc,
  );
  inTime = inData.finalTime;
  inText = inData.finalText;

  if (type === "status") {
    const outDt = DateTime.fromISO(out, {
      zone: timeSet !== "gmt" ? ogTz : "UTC",
    });
    outFormat = !isNaN(outDt.hour)
      ? `${String(outDt.hour).padStart(2, "0")}:${String(outDt.minute).padStart(
          2,
          "0",
        )},${dateSet !== "date" ? outDt.weekdayShort : outDt.toFormat("MM/dd")}`
      : "--:-- ---";

    const outDayStatus = oLat
      ? DayStatus(outFormat.split(",")[0], oLat, oLon, ogTz)
      : null;

    const inDt = DateTime.fromISO(inTime, {
      zone: timeSet !== "gmt" ? dstTz : "UTC",
    });
    inFormat = !isNaN(inDt.hour)
      ? `${String(inDt.hour).padStart(2, "0")}:${String(inDt.minute).padStart(
          2,
          "0",
        )},${dateSet !== "date" ? inDt.weekdayShort : inDt.toFormat("MM/dd")}`
      : "--:-- ---";
    const inDayStatus = dLat
      ? DayStatus(inFormat.split(",")[0], dLat, dLon, dstTz)
      : null;

    outColor = StatusColor(
      outDt,
      flight.dep_time_utc
        ? flight.dep_time_utc.replace(" ", "T") + ":00Z"
        : flight.dep_time_utc,
    ).color;

    inColor = StatusColor(
      inDt,
      flight.arr_time_utc
        ? flight.arr_time_utc.replace(" ", "T") + ":00Z"
        : flight.arr_time_utc,
    ).color;

    outVar = !isNaN(outDt.hour)
      ? StatusColor(
          outDt,
          flight.dep_time_utc
            ? flight.dep_time_utc.replace(" ", "T") + ":00Z"
            : flight.dep_time_utc,
        ).var
      : { time: "--", sign: "" };

    inVar = !isNaN(inDt.hour)
      ? StatusColor(
          inDt,
          flight.arr_time_utc
            ? flight.arr_time_utc.replace(" ", "T") + ":00Z"
            : flight.arr_time_utc,
        ).var
      : { time: "--", sign: "" };

    return {
      out_status: {
        color: outColor,
        state: outText,
        formatTime: outFormat.split(",")[0],
        formatDate: outFormat.split(",")[1],
        var: outVar,
        dayStatus: outDayStatus,
      },

      in_status: {
        color: inColor,
        state: inText,
        formatTime: inFormat.split(",")[0],
        formatDate: inFormat.split(",")[1],
        var: inVar,
        dayStatus: inDayStatus,
      },
    };
  } else {
    const formatDuration = (secs) => {
      if (!Number.isFinite(secs)) return "--";
      if (secs <= 0) return "0h 0m";
      const hours = Math.floor(secs / 3600);
      const mins = Math.floor((secs - hours * 3600) / 60);
      return `${hours}h ${mins}m`;
    };

    const now = DateTime.now().toSeconds();
    const inSecs = inTime
      ? DateTime.fromISO(inTime, { zone: "UTC" }).toSeconds()
      : NaN;
    const outSecs = out
      ? DateTime.fromISO(out, { zone: "UTC" }).toSeconds()
      : NaN;

    const rawTotal = inSecs - outSecs;
    let rawRemaining = inSecs - now;
    let status = null;

    const timeDep = TimeType(
      flight.dep_actual_utc,
      flight.dep_estimated_utc,
      flight.dep_time_utc,
    );

    if (
      (flight.dep_estimated_utc || flight.dep_time_utc) &&
      timeDep?.finalTime
    ) {
      const depSecs = DateTime.fromISO(timeDep.finalTime, {
        zone: "UTC",
      }).toSeconds();
      if (Number.isFinite(depSecs) && depSecs - now > 0) {
        rawRemaining = depSecs - now;
        status = "Departs in";
      }
    }

    const pct =
      status === "Departs in" || !Number.isFinite(rawTotal) || rawTotal <= 0
        ? 0
        : Math.min(
            100,
            Math.max(0, Math.round((1 - rawRemaining / rawTotal) * 100)),
          );

    return {
      total: formatDuration(rawTotal),
      remaining: formatDuration(rawRemaining),
      pct,
      status,
    };
  }
}
