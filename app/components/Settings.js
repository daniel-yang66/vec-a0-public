"use client";
import Blur from "./Blur";
import { useState, useEffect } from "react";
import { IoMdCloseCircle } from "react-icons/io";
export default function Settings({
  onSetSettings,
  settings,
  onSetSettingsClose,
  dark,
}) {
  const [active, setActive] = useState(settings);

  const UpdateSetting = (key, newValue) => {
    onSetSettings((prev) => {
      const newSettings = {
        ...prev,
        [key]: newValue,
      };
      localStorage.setItem("settings", JSON.stringify(newSettings));
      return newSettings;
    });

    setActive((prev) => {
      return {
        ...prev,
        [key]: newValue,
      };
    });
  };

  useEffect(() => {
    setActive(settings);
  }, [settings]);

  return (
    <>
      <Blur />
      <div
        className={`fixed top-[33vh] min-[768px]:top-[35vh] min-[1000px]:top-[30vh] left-[2vw] md:left-[30vw] z-40 flex flex-col gap-2 items-center justify-center w-[96vw] h-[34vh] min-[768px]:h-[30vh] md:w-[40vw] min-[1000px]:h-[40vh] rounded-lg bg-linear-to-br ${dark ? "from-slate-900 to-blue-800" : "from-slate-900 to-blue-500"} border-2 border-solid border-slate-400 p-2`}
      >
        <IoMdCloseCircle
          className="text-[30px] absolute top-1 right-1 text-red-500"
          onClick={() => onSetSettingsClose(true)}
        />
        <div className="flex flex-col gap-2">
          <div className="flex gap-4 items-center">
            <p className="text-blue-300 text-lg font-semibold">Units</p>
            <div className="flex gap-2">
              <span
                onClick={() => {
                  UpdateSetting("unit", "av");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.unit === "av" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Aviation
              </span>
              <span
                onClick={() => {
                  UpdateSetting("unit", "imp");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.unit === "imp" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Imperial
              </span>
              <span
                onClick={() => {
                  UpdateSetting("unit", "met");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.unit === "met" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Metric
              </span>
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <p className="text-blue-300 text-lg font-semibold">Auto Refresh</p>
            <div className="flex gap-2">
              <span
                onClick={() => {
                  UpdateSetting("refresh", "off");
                  autoRefresh.current = "off";
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.refresh === "off" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Off
              </span>
              <span
                onClick={() => {
                  UpdateSetting("refresh", "on");
                  autoRefresh.current = "on";
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.refresh === "on" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                On
              </span>
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <p className="text-blue-300 text-lg font-semibold">Dark Mode</p>
            <div className="flex gap-2">
              <span
                onClick={() => {
                  UpdateSetting("darkMode", "auto");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.darkMode === "auto" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Auto
              </span>
              <span
                onClick={() => {
                  UpdateSetting("darkMode", "off");

                  UpdateSetting("dark", false);
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.darkMode === "off" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Off
              </span>
              <span
                onClick={() => {
                  UpdateSetting("darkMode", "on");

                  UpdateSetting("dark", true);
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.darkMode === "on" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                On
              </span>
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <p className="text-blue-300 text-lg font-semibold">Time</p>
            <div className="flex gap-2">
              <span
                onClick={() => {
                  UpdateSetting("time", "local");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.time === "local" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                Local
              </span>
              <span
                onClick={() => {
                  UpdateSetting("time", "gmt");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.time === "gmt" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                GMT
              </span>
            </div>
          </div>
          <div className="flex gap-4 items-center">
            <p className="text-blue-300 text-lg font-semibold">Date</p>
            <div className="flex gap-2">
              <span
                onClick={() => {
                  UpdateSetting("date", "dow");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.date === "dow" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                DoW
              </span>
              <span
                onClick={() => {
                  UpdateSetting("date", "date");
                }}
                className={`grid items-center justify-items-center text-slate-900 ${active.date === "date" ? "bg-blue-400" : "bg-slate-400"} font-semibold rounded-lg hover:cursor-pointer text-md px-2`}
              >
                MM/DD
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
