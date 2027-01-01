import { FaPlaneDeparture, FaPlaneArrival, FaInfoCircle } from "react-icons/fa";
import { StatusOrProgress } from "../utils/FlightFunctions";
import { LuMoon, LuSunMedium } from "react-icons/lu";

export default function FlightTimes({ data, tz, wx, settings, onSetDetails }) {
  if (!data || !tz || !wx) return;
  const timeData = StatusOrProgress(
    data,
    tz.origin,
    tz.destination,
    "status",
    wx.origin.latest.info.latitude,
    wx.origin.latest.info.longitude,
    wx.destination.latest.info.latitude,
    wx.destination.latest.info.longitude,
    settings.time,
    settings.date,
  );

  return (
    <section
      className={`min-[768px]:h-[20vh] min-[1000px]:h-[28vh] lmd:h-auto! lmd:flex-1 min-[768px]:w-[48vw] min-[1000px]:w-[40vw] lmd:w-full! flex flex-col gap-2 flex gap-4 text-sm md:text-md md:mr-2 text-slate-300 overflow-auto`}
    >
      <div className="h-full p-[5px] rounded-xl flex flex-col gap-2 bg-linear-to-br from-slate-900 to-blue-900 border-2 border-solid border-blue-800 overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`w-[10px] h-[10px] flex-none rounded-full ${timeData.out_status.color}`}
            ></span>

            <div className="flex gap-2 items-center">
              <h3 className="text-slate-300 text-lg">
                Departure{" - "}
                {`${timeData.out_status.var.time.replace("+", "").replace("-", "")}${timeData.out_status.var.sign === "+" ? " late" : " early"}`}
              </h3>
              <FaInfoCircle
                onClick={() => onSetDetails("on,dep")}
                className={`text-blue-400 text-lg`}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <p className="text-lg text-blue-300">
              {timeData.out_status.formatDate}
            </p>
            {timeData.out_status.dayStatus ? (
              timeData.out_status.dayStatus === "day" ? (
                <LuSunMedium className="text-2xl text-orange-300" />
              ) : (
                <LuMoon className="text-2xl text-purple-400" />
              )
            ) : (
              <></>
            )}
          </div>
        </div>

        <div className="flex gap-6">
          <div className="flex gap-4 items-center">
            <div className="flex items-center gap-2">
              <FaPlaneDeparture
                className={`md:text-[30px] text-[24px] text-blue-400 shrink-0`}
              />
              <p className="text-3xl text-blue-300">{`${timeData.out_status.formatTime}`}</p>
              <p className="text-slate-400 text-xl">{`Terminal ${
                data.dep_terminal ? data.dep_terminal : "--"
              }, Gate ${data.dep_gate ? data.dep_gate : "--"}`}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="h-full p-[5px] rounded-xl flex flex-col gap-2 bg-linear-to-br from-slate-900 to-blue-900 border-2 border-solid border-blue-800 overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`w-[10px] h-[10px] flex-none rounded-full ${timeData.in_status.color}`}
            ></span>
            <div className="flex gap-2 items-center">
              <h3 className="text-slate-300 text-lg">
                Arrival{" - "}
                {`${timeData.in_status.var.time.replace("+", "").replace("-", "")}${timeData.in_status.var.sign === "+" ? " late" : " early"}`}
              </h3>
              <FaInfoCircle
                onClick={() => onSetDetails("on,arr")}
                className={`text-blue-400 text-lg`}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <p className="text-lg text-blue-300">
              {timeData.in_status.formatDate}
            </p>
            {timeData.in_status.dayStatus ? (
              timeData.in_status.dayStatus === "day" ? (
                <LuSunMedium className="text-2xl text-orange-300" />
              ) : (
                <LuMoon className="text-2xl text-purple-400" />
              )
            ) : (
              <></>
            )}
          </div>
        </div>

        <div className="flex gap-4 items-center">
          <div className="flex items-center gap-2">
            <FaPlaneArrival
              className={`md:text-[30px] text-[24px] text-yellow-500 shrink-0`}
            />
            <p className="text-3xl text-blue-300">{`${timeData.in_status.formatTime}`}</p>
            <p className="text-slate-400 text-xl">{`Terminal ${
              data.arr_terminal ? data.arr_terminal : "--"
            }, Gate ${data.arr_gate ? data.arr_gate : "--"}`}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
