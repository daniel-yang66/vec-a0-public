"use server";

export default async function TurbComponents(
  coords,
  alt1,
  alt2,
  alt3,
  start,
  end,
) {
  const API_TOKEN = process.env.GRIB_STREAM_TOKEN;

  let payload = {
    fromTime: start,
    untilTime: end,
    coordinates: Array.from(coords.values()),
    variables: [
      { name: "VVEL", level: alt1, info: "" },
      { name: "UGRD", level: alt1, info: "" },
      { name: "VGRD", level: alt1, info: "" },
      { name: "HGT", level: alt2, info: "" },
      { name: "UGRD", level: alt2, info: "" },
      { name: "VGRD", level: alt2, info: "" },
      { name: "UGRD", level: alt3, info: "" },
      { name: "VGRD", level: alt3, info: "" },
      { name: "HGT", level: alt3, info: "" },
    ],
  };

  const res = await fetch("https://gribstream.com/api/v2/gfs/timeseries", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    cache: "force-cache",
    next: { revalidate: 1200 },
  });

  const data = await res.json();
  return data;
}
